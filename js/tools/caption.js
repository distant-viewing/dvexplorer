import { imageCard } from '../app/views.js';
import { escapeHtml } from '../app/site.js';

export default {
  place: imageCard,

  // output: [{ generated_text }]
  show(card, output) {
    card.result.innerHTML = '<strong>Predicted Caption</strong>: ' +
      `<span class="has-text-success">${escapeHtml(output[0].generated_text)}</span>`;
  },

  columns: ['path', 'caption'],
  rows: (item, output) => [[item.name, output[0].generated_text]],
};
