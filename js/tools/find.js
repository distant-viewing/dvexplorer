import { imageCard, colour, maskCanvas } from '../app/views.js';

let phrases = null;     // the text box under the buttons
let threshold = null;   // the lowest score box beside it
let model = null;       // kept from the latest run, for clicks on an image

// what to look for: the parts of the text box between commas
const wanted = () =>
  [...new Set(phrases.value.split(',').map((phrase) => phrase.trim()).filter(Boolean))];

// the share of the image that a mask covers, and the box around it
const measure = function ({ data, width, height }) {
  let count = 0;
  const box = { xmin: width, ymin: height, xmax: 0, ymax: 0 };
  for (let i = 0; i < data.length; i++) {
    if (data[i] === 0) continue;
    count += 1;
    const x = i % width;
    const y = Math.floor(i / width);
    box.xmin = Math.min(box.xmin, x);
    box.xmax = Math.max(box.xmax, x + 1);
    box.ymin = Math.min(box.ymin, y);
    box.ymax = Math.max(box.ymax, y + 1);
  }
  if (count === 0) return { proportion: 0, box: { xmin: 0, ymin: 0, xmax: 0, ymax: 0 } };
  return {
    proportion: count / data.length,
    box: {
      xmin: box.xmin / width, ymin: box.ymin / height,
      xmax: box.xmax / width, ymax: box.ymax / height,
    },
  };
};

// draw one found thing on the card: its outline filled in, and its box
const draw = function (card, { label, score, box, mask }, rgb) {
  card.frame.append(maskCanvas(mask, rgb));

  const frame = document.createElement('div');
  frame.className = 'bounding-box';
  Object.assign(frame.style, {
    borderColor: `rgb(${rgb.join(' ')})`,
    left: `${100 * box.xmin}%`,
    top: `${100 * box.ymin}%`,
    width: `${100 * (box.xmax - box.xmin)}%`,
    height: `${100 * (box.ymax - box.ymin)}%`,
  });
  const tag = document.createElement('span');
  tag.className = 'bounding-box-label';
  tag.textContent = `${label} ${score.toFixed(2)}`;
  tag.style.backgroundColor = `rgb(${rgb.join(' ')})`;
  frame.append(tag);
  card.frame.append(frame);
};

export default {
  setup({ options, rerun }) {
    options.innerHTML = `
      <div class="find-options">
        <label for="find-phrases">Look for:</label>
        <input class="input is-small" type="text" id="find-phrases"
          value="horse, person, dog" placeholder="things to find, with commas between" />
        <label for="find-threshold">Lowest score:</label>
        <input class="input is-small" type="number" id="find-threshold"
          value="0.3" min="0.05" max="0.95" step="0.05" />
        <button class="button is-small is-success" type="button">Search</button>
      </div>`;
    phrases = options.querySelector('#find-phrases');
    threshold = options.querySelector('#find-threshold');

    // search the images of the latest run again, once there has been one
    const search = () => {
      if (model) rerun();
    };
    options.querySelector('button').addEventListener('click', search);
    for (const input of [phrases, threshold]) {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') search();
      });
    }
  },

  place: imageCard,

  // The result is [{ label, score, box, mask, proportion }]: one entry for
  // everything found, with the phrase that found it as its label, and one
  // for every click on the image afterwards.
  async annotate(item, loaded) {
    model = loaded;
    const lowest = Math.min(Math.max(parseFloat(threshold.value) || 0.3, 0.05), 0.95);
    const found = await model.run(item.url, { phrases: wanted(), threshold: lowest });
    return found.map((entry) => ({ ...entry, proportion: measure(entry.mask).proportion }));
  },

  show(card, found, item) {
    const labels = wanted();
    // a colour for each thing, so that neighbours can be told apart
    found.forEach((entry, index) => draw(card, entry, colour(index)));

    const describe = function () {
      const counts = new Map();
      for (const { label } of found) {
        if (labels.includes(label)) counts.set(label, (counts.get(label) ?? 0) + 1);
      }
      const summary = [...counts].map(([label, count]) => `${label} (${count})`).join('; ');
      card.result.textContent =
        `${summary === '' ? 'Nothing was found.' : `Found: ${summary}.`} ` +
        'Click on the image to outline whatever is at that spot.';
    };
    describe();

    // a click outlines what is under the pointer and adds it to the result
    let clicks = 0;
    const before = found.length;
    let busy = false;
    card.frame.classList.add('is-clickable');
    card.frame.addEventListener('click', async (event) => {
      if (busy) return;
      busy = true;
      const area = card.frame.getBoundingClientRect();
      const point = [
        (event.clientX - area.left) / area.width,
        (event.clientY - area.top) / area.height,
      ];
      try {
        const { score, mask } = await model.run(item.url, { point });
        clicks += 1;
        const entry = { label: `click ${clicks}`, score, mask, ...measure(mask) };
        found.push(entry);
        draw(card, entry, colour(before + clicks - 1));
        describe();
      } catch (error) {
        console.error(error);
      } finally {
        busy = false;
      }
    });
  },

  columns: ['path', 'label', 'score', 'xmin', 'ymin', 'xmax', 'ymax', 'proportion'],
  rows: (item, found) =>
    found.length === 0
      ? [[item.name, 'Nothing found', '', '', '', '', '', '']]
      : found.map(({ label, score, box, proportion }) =>
          [item.name, label, score, box.xmin, box.ymin, box.xmax, box.ymax, proportion]),
};
