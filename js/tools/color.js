import { gallery, ranked, imagePixels } from '../app/views.js';
import { fetchJson } from '../app/site.js';

// The palettes on offer: file in data/ -> name in the list.
const SCHEMES = {
  rgb: 'Tertiary and Hues (86)',
  lecorbusier: 'Le Corbusier (63)',
};

// a pixel counts towards its nearest palette colour only if it is this
// close to it (sum of the differences in red, green and blue)
const MAX_DISTANCE = 72;

// an image must have this share of a colour to be listed under it
const MIN_SHARE = 0.001;

let select;         // the palette list under the buttons
let scheme = [];    // the chosen palette: [{ hex, name, r, g, b }]

// the share of the image's pixels nearest to each colour of the palette
const colourShares = function ({ data }, palette) {
  const counts = new Array(palette.length).fill(0);

  for (let i = 0; i < data.length; i += 4) {
    let nearest = -1;
    let smallest = Infinity;
    for (let j = 0; j < palette.length; j++) {
      const distance = Math.abs(palette[j].r - data[i]) +
        Math.abs(palette[j].g - data[i + 1]) +
        Math.abs(palette[j].b - data[i + 2]);
      if (distance < smallest) {
        smallest = distance;
        nearest = j;
      }
    }
    if (smallest < MAX_DISTANCE) counts[nearest] += 1;
  }
  return counts.map((count) => count / (data.length / 4));
};

export default {
  // the list of palettes; choosing another one runs the images again
  setup({ options, rerun }) {
    options.innerHTML = `
      <div class="language-select">
        <div class="select-label">Select color scheme:</div>
        <select class="select"></select>
      </div>`;
    select = options.querySelector('select');
    for (const [file, name] of Object.entries(SCHEMES)) select.add(new Option(name, file));
    select.addEventListener('change', rerun);
  },

  async begin() {
    select.disabled = true;
    try {
      scheme = await fetchJson(`data/${select.value}.json`);
    } finally {
      select.disabled = false;
    }
  },

  // the result is a list with one share per palette colour
  annotate: async (item) => colourShares(await imagePixels(item.url), scheme),

  // the palette colours found in the images; clicking one lists the images
  // that contain it, most of it first
  finish(output, results) {
    const palette = scheme;
    const present = palette
      .map((colour, index) => index)
      .filter((index) => results.some(({ result }) => result[index] > MIN_SHARE));

    output.insertAdjacentHTML('beforeend', `
      <span class="pr-3"><strong>Select a color to sort by:</strong></span>
      <div class="palette-grid"></div>
      <p class="palette-label has-text-centered">&nbsp;</p>`);
    const swatches = output.querySelector('.palette-grid');
    const label = output.querySelector('.palette-label');

    let grid;
    let selected = null;

    const name = function (index) {
      label.textContent = index === null ? ' ' : palette[index].name;
      // white would be invisible, so its name is written in light grey
      if (index !== null) {
        label.style.color = palette[index].hex.toUpperCase() === '#FFFFFF' ? '#E6E6E6' : palette[index].hex;
      }
    };

    const choose = function (index) {
      selected = index;
      for (const swatch of swatches.children) {
        swatch.classList.toggle('is-selected', Number(swatch.dataset.index) === index);
      }
      name(index);
      const entries = ranked(results, results.map(({ result }) => result[index]))
        .filter(({ score }) => score > MIN_SHARE);
      grid = gallery(output, entries, { grid });
    };

    for (const index of present) {
      const swatch = document.createElement('div');
      swatch.className = 'palette-grid-item';
      swatch.style.backgroundColor = palette[index].hex;
      swatch.dataset.index = index;
      swatch.title = palette[index].name;
      swatch.addEventListener('click', () => choose(index));
      swatch.addEventListener('mouseenter', () => name(index));
      swatch.addEventListener('mouseleave', () => name(selected));
      swatches.append(swatch);
    }

    if (present.length > 0) choose(present[0]);
    else label.textContent = 'None of the colors in this scheme were found.';
  },

  // the examples are stored for every palette
  variant: () => select.value,
  setVariant(file) {
    select.value = file;
  },
  variants: () => Object.keys(SCHEMES),

  columns: ['path', 'color', 'color_name', 'percentage'],
  rows: (item, shares) => shares.map((share, index) =>
    [item.name, scheme[index].hex, scheme[index].name, share]),
};
