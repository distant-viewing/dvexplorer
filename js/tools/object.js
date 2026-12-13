import { imageCard, colour } from '../app/views.js';

export default {
  place: imageCard,

  // detections: [{ label, score, box: { xmin, ymin, xmax, ymax } }, ...]
  // with box values as fractions of the image size
  show(card, detections) {
    // one colour per label, in order of first appearance
    const labels = [...new Set(detections.map(({ label }) => label))];

    for (const { label, box } of detections) {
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
      tag.textContent = label;
      tag.style.backgroundColor = rgb;

      frame.append(tag);
      card.frame.append(frame);
    }

    if (detections.length === 0) card.result.textContent = 'No objects detected.';
  },

  columns: ['path', 'label', 'score', 'xmin', 'ymin', 'xmax', 'ymax'],
  rows: (item, detections) =>
    detections.length === 0
      ? [[item.name, 'No detections', '', '', '', '', '']]
      : detections.map(({ label, score, box }) =>
          [item.name, label, score, box.xmin, box.ymin, box.xmax, box.ymax]),
};
