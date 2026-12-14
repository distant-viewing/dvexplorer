import { imageCard } from '../app/views.js';

// what the model can be asked to write, by the name of its task
const KINDS = {
  '<CAPTION>': 'A short caption',
  '<DETAILED_CAPTION>': 'A detailed caption',
  '<MORE_DETAILED_CAPTION>': 'A longer description',
  '<OCR>': 'The text in the image',
};

let kind = null;   // the <select> under the buttons
let ran = false;   // whether there are images to write about again

export default {
  setup({ options, rerun }) {
    options.innerHTML = `
      <div class="language-select">
        <div class="select-label">Write:</div>
        <select class="select" id="select-caption"></select>
      </div>`;
    kind = options.querySelector('select');
    for (const [task, name] of Object.entries(KINDS)) kind.add(new Option(name, task));

    // a new choice writes again about the images of the latest run
    kind.addEventListener('change', () => {
      if (ran) rerun();
    });
  },

  begin() {
    ran = true;
  },

  place: imageCard,

  // the result is { kind, text }
  async annotate(item, model) {
    const task = kind.value;
    return { kind: KINDS[task], text: await model.run(item.url, { task }) };
  },

  show(card, { kind: name, text }) {
    const label = document.createElement('strong');
    label.textContent = `${name}: `;
    const written = document.createElement('span');
    written.className = 'has-text-success';
    written.textContent = text === '' ? '(nothing)' : text;
    card.result.append(label, written);
  },

  // every kind of writing is stored for the examples
  variant: () => kind.value,
  setVariant(task) {
    kind.value = task;
  },
  variants: () => Object.keys(KINDS),

  columns: ['path', 'kind', 'caption'],
  rows: (item, { kind: name, text }) => [[item.name, name, text]],
};
