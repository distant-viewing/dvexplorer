import { imageCard } from '../app/views.js';
import { escapeHtml } from '../app/site.js';

export default {
  place: imageCard,

  // labels: [{ label, score }, ...], most likely first
  show(card, labels) {
    const parts = labels.map(({ label, score }) =>
      `<span class="has-text-success">${escapeHtml(label)}</span> ` +
      `(${(score * 100).toFixed(2)}%)`);
    card.result.innerHTML = `<strong>Predicted Categories</strong>: ${parts.join('; ')}`;
  },

  columns: ['path', 'label', 'score'],
  rows: (item, labels) => labels.map(({ label, score }) => [item.name, label, score]),
};
