// What the text tools share: a box for typing an input, each input shown as
// a paragraph with its result underneath, and the result written as a list
// of labels with percentages.

import { escapeHtml } from './site.js';

// `heading` introduces the result ('Predicted Sentiment'). `parts(result)`
// returns the [label, score] pairs to list, or a message to show instead.
// `columns` and `rows` describe the CSV download, as for any tool, and
// `annotate` may replace the default of running the model on the text.
export const textTool = ({ heading, parts, columns, rows, annotate }) => ({
  annotate,
  columns,
  rows,

  // a box at the top of the output: Enter runs the tool on what was typed
  begin({ output, run }) {
    output.insertAdjacentHTML('beforeend', `
      <div class="control mx-6 my-3">
        <input class="input is-success" type="text" placeholder="input text" />
      </div>`);
    const box = output.querySelector('input');
    box.addEventListener('keydown', (event) => {
      const text = box.value.trim();
      if (event.key === 'Enter' && text !== '') run([{ text, name: 'manualInput' }]);
    });
    box.focus();
  },

  place(item, output) {
    const paragraph = document.createElement('p');
    paragraph.className = 'output-paragraph';
    paragraph.textContent = item.text;

    const result = document.createElement('span');
    result.className = 'output-result pb-5';

    output.append(paragraph, result);
    return { result };
  },

  show(slot, result) {
    const found = parts(result);
    const list = typeof found === 'string'
      ? escapeHtml(found)
      : found.map(([label, score]) =>
          `<span class="has-text-success">${escapeHtml(label)}</span> ` +
          `(${(100 * score).toFixed(2)}%)`).join('; ');
    slot.result.innerHTML = `<strong>${escapeHtml(heading)}</strong>: ${list}`;
  },
});

// A tool whose model gives each text a list of [{ label, score }].
export const labelTool = (heading) => textTool({
  heading,
  parts: (labels) => labels.map(({ label, score }) => [label, score]),
  columns: ['path', 'input', 'label', 'score'],
  rows: (item, labels) => labels.map(({ label, score }) => [item.name, item.text, label, score]),
});
