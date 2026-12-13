import { imageCard, colour, maskCanvas, boxFrame } from '../app/views.js';
import { masksArchive } from '../app/download.js';
import { packMask, unpackMask } from '../app/stored.js';

const COLUMNS = ['path', 'label', 'score', 'xmin', 'ymin', 'xmax', 'ymax', 'proportion'];

let phrases = null;     // the text box under the buttons
let threshold = null;   // the lowest score box beside it
let page = null;        // the page's context, for clicks on an image

// What is looked for in each example when its results are stored, so that
// the example can be shown before the models are loaded.
const PRESETS = {
  starter: 'horse, person, dog',
  met: 'person, hat, table',
  usda: 'fruit, leaf, stem',
  fsaowi: 'person, tree, building',
  'women-still': 'person, face',
  documerica: 'person, boat, car',
  imagenet: 'person, bottle, phone',
  mscoco: 'person, horse, umbrella',
};

const lowest = () => Math.min(Math.max(parseFloat(threshold.value) || 0.3, 0.05), 0.95);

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

// Draw one found thing on the card: its outline filled in, its box, and
// an entry in the list under the image. Returns the three elements.
const draw = function (card, { label, score, box, mask }, rgb) {
  const canvas = maskCanvas(mask, rgb);
  const frame = boxFrame(box, `${label} ${score.toFixed(2)}`, rgb);
  card.frame.append(canvas, frame);

  const entry = document.createElement('span');
  entry.className = 'found-item';
  entry.innerHTML = '<span class="found-swatch"></span><span></span>';
  entry.firstChild.style.backgroundColor = `rgb(${rgb.join(' ')})`;
  entry.lastChild.textContent = `${label} ${score.toFixed(2)}`;
  card.list.append(entry);
  return { canvas, frame, entry };
};

export default {
  setup(context) {
    const { options, rerun } = context;
    page = context;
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

    // search the images of the latest run again
    const search = () => rerun();
    options.querySelector('button').addEventListener('click', search);
    for (const input of [phrases, threshold]) {
      input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') search();
      });
    }
  },

  // the card gets a list of what was found, above its line of text
  place(item, output) {
    const card = imageCard(item, output);
    card.list = document.createElement('div');
    card.list.className = 'found-list';
    card.result.before(card.list);
    return card;
  },

  // The result is [{ label, score, box, mask, proportion }]: one entry for
  // everything found, with the phrase that found it as its label, and one
  // for every click on the image afterwards.
  async annotate(item, model) {
    const found = await model.run(item.url, { phrases: wanted(), threshold: lowest() });
    return found.map((entry) => ({ ...entry, proportion: measure(entry.mask).proportion }));
  },

  show(card, found, item) {
    const drawn = [];

    // pointing at an entry of the list picks that thing out in the image
    const pick = function (chosen) {
      for (const parts of drawn) {
        parts.canvas.style.opacity = chosen === null ? '' : (parts === chosen ? 0.8 : 0.1);
        parts.frame.classList.toggle('is-dimmed', chosen !== null && parts !== chosen);
        parts.entry.classList.toggle('is-picked', parts === chosen);
      }
    };

    // a colour for each thing, so that neighbours can be told apart
    const add = function (entry) {
      const parts = draw(card, entry, colour(drawn.length));
      parts.entry.addEventListener('mouseenter', () => pick(parts));
      parts.entry.addEventListener('mouseleave', () => pick(null));
      drawn.push(parts);
    };
    found.forEach(add);

    card.result.textContent =
      `${found.length === 0 ? 'Nothing was found. ' : ''}` +
      'Click on the image to outline whatever is at that spot.';

    // a click outlines what is under the pointer and adds it to the result
    let clicks = 0;
    let busy = false;
    card.frame.classList.add('is-clickable');
    card.frame.addEventListener('click', async (event) => {
      if (busy) return;
      if (!page.model) {
        page.askForModel();
        return;
      }
      busy = true;
      const area = card.frame.getBoundingClientRect();
      const point = [
        (event.clientX - area.left) / area.width,
        (event.clientY - area.top) / area.height,
      ];
      try {
        const { score, mask } = await page.model.run(item.url, { point });
        clicks += 1;
        const entry = { label: `click ${clicks}`, score, mask, ...measure(mask) };
        found.push(entry);
        add(entry);
      } catch (error) {
        console.error(error);
      } finally {
        busy = false;
      }
    });
  },

  // what is looked for and the lowest score, as 'horse, dog|0.3'
  variant: () => `${wanted().join(', ')}|${lowest()}`,
  setVariant(variant) {
    [phrases.value, threshold.value] = variant.split('|');
  },
  variants: (key) => [`${PRESETS[key.replace(/-(short|long)$/, '')] ?? PRESETS.starter}|0.3`],

  pack: (found) => found.map((entry) => ({ ...entry, mask: packMask(entry.mask) })),
  unpack: (found) => found.map((entry) => ({ ...entry, mask: unpackMask(entry.mask) })),

  // the table of what was found and the outline of each thing
  download: (results) => masksArchive(
    COLUMNS,
    results.flatMap(({ item, result }) =>
      result.length === 0
        ? [[item.name, 'Nothing found', '', '', '', '', '', '']]
        : result.map(({ label, score, box, proportion }) =>
            [item.name, label, score, box.xmin, box.ymin, box.xmax, box.ymax, proportion])),
    results.flatMap(({ item, result }) =>
      result.map(({ label, mask }) => ({ image: item.name, label, mask }))),
  ),
};
