import { imageCard, colour } from '../app/views.js';

// A page that draws a box around each thing a model finds. The model is
// asked for every box it is at all sure of, and a slider under the buttons
// then chooses how sure it has to be for a box to be shown (and to be in
// the download), so that moving it does not run the model again.
//
//   threshold   where the slider starts, from 0 to 1
//   nothing     what to say about an image in which nothing is found
export function detectionTool({ threshold, nothing }) {
  let slider = null;   // the slider under the buttons
  let cards = [];      // every card of the latest run, to redraw when it moves

  const lowest = () => Number(slider.value);

  // detections: [{ label, score, box: { xmin, ymin, xmax, ymax } }, ...]
  // with box values as fractions of the image size
  const draw = function (card) {
    for (const frame of card.frame.querySelectorAll('.bounding-box')) frame.remove();
    const shown = card.detections.filter(({ score }) => score >= lowest());

    // one colour per label, in order of first appearance
    const labels = [...new Set(card.detections.map(({ label }) => label))];
    const counts = new Map();

    for (const { label, score, box } of shown) {
      counts.set(label, (counts.get(label) ?? 0) + 1);
      const rgb = `rgb(${colour(labels.indexOf(label)).join(' ')})`;

      const frame = document.createElement('div');
      frame.className = 'bounding-box';
      Object.assign(frame.style, {
        borderColor: rgb,
        left: `${100 * box.xmin}%`,
        top: `${100 * box.ymin}%`,
        width: `${100 * (box.xmax - box.xmin)}%`,
        height: `${100 * (box.ymax - box.ymin)}%`,
      });

      const tag = document.createElement('span');
      tag.className = 'bounding-box-label';
      tag.textContent = `${label} ${score.toFixed(2)}`;
      tag.style.backgroundColor = rgb;

      frame.append(tag);
      card.frame.append(frame);
    }

    card.result.textContent = shown.length === 0
      ? nothing
      : `Found: ${[...counts].map(([label, count]) => `${label} (${count})`).join('; ')}.`;
  };

  return {
    setup({ options }) {
      options.innerHTML = `
        <div class="score-slider">
          <label for="lowest-score">Lowest score shown:</label>
          <input type="range" id="lowest-score" min="0.05" max="0.95" step="0.05"
            value="${threshold}" />
          <output for="lowest-score">${threshold.toFixed(2)}</output>
        </div>`;
      slider = options.querySelector('input');
      slider.addEventListener('input', () => {
        options.querySelector('output').textContent = lowest().toFixed(2);
        cards.forEach(draw);
      });
    },

    begin() {
      cards = [];
    },

    place: imageCard,

    show(card, detections) {
      card.detections = detections;
      cards.push(card);
      draw(card);
    },

    columns: ['path', 'label', 'score', 'xmin', 'ymin', 'xmax', 'ymax'],
    rows(item, detections) {
      const shown = detections.filter(({ score }) => score >= lowest());
      return shown.length === 0
        ? [[item.name, 'No detections', '', '', '', '', '']]
        : shown.map(({ label, score, box }) =>
            [item.name, label, score, box.xmin, box.ymin, box.xmax, box.ymax]);
    },
  };
}

export default detectionTool({ threshold: 0.5, nothing: 'No objects detected.' });
