import { imageCard, scoreBars } from '../app/views.js';

export default {
  place: imageCard,

  // labels: [{ label, score }, ...], most likely first
  show(card, labels) {
    card.result.replaceChildren(scoreBars('Predicted Categories', labels).root);
  },

  columns: ['path', 'label', 'score'],
  rows: (item, labels) => labels.map(({ label, score }) => [item.name, label, score]),
};
