import { gallery, ranked } from '../app/views.js';

// how alike two embeddings are: 1 for identical, around 0 for unrelated
export const similarity = function (a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

// The embedding of an image, reusing a stored one when there is one.
export const embedImage = async (item, model) =>
  item.precomputed ? Float32Array.from(item.precomputed) : model.run(item.url);

// The download for embeddings, in the form the upload dialog reads back:
// { image: { name: [numbers] } }, with numbers kept to six digits.
export const embeddingsFile = function (results, extra = {}) {
  const image = Object.fromEntries(results.map(({ item, result }) => [item.name, [...result]]));
  const content = JSON.stringify(
    { image, ...extra },
    (key, value) => (typeof value === 'number' ? Number(value.toPrecision(6)) : value),
  );
  return { name: 'data.json', type: 'application/json', content };
};

// Where each embedding falls along the two directions in which the
// embeddings differ most (their first two principal components), as
// [x, y] pairs scaled to run from 0 to 1. Images with similar embeddings
// land near each other.
export const layout = function (vectors) {
  const size = vectors[0].length;
  const mean = new Float64Array(size);
  for (const vector of vectors) {
    for (let i = 0; i < size; i++) mean[i] += vector[i] / vectors.length;
  }
  const centred = vectors.map((vector) => Float64Array.from(vector, (value, i) => value - mean[i]));
  const along = (vector, direction) => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += vector[i] * direction[i];
    return sum;
  };

  // a direction is found by starting anywhere and repeatedly replacing it
  // with the sum of the embeddings, each weighted by how far it lies along
  // the direction; the second is kept at right angles to the first
  const directions = [];
  for (let found = 0; found < 2; found++) {
    let direction = Float64Array.from({ length: size }, (_, i) => Math.sin(i + 1 + found));
    for (let round = 0; round < 60; round++) {
      const next = new Float64Array(size);
      for (const vector of centred) {
        const weight = along(vector, direction);
        for (let i = 0; i < size; i++) next[i] += weight * vector[i];
      }
      for (const earlier of directions) {
        const shared = along(next, earlier);
        for (let i = 0; i < size; i++) next[i] -= shared * earlier[i];
      }
      const length = Math.sqrt(along(next, next)) || 1;
      direction = next.map((value) => value / length);
    }
    directions.push(direction);
  }

  const spread = directions.map((direction) => {
    const places = centred.map((vector) => along(vector, direction));
    const low = Math.min(...places);
    const range = Math.max(...places) - low || 1;
    return places.map((place) => (place - low) / range);
  });
  return vectors.map((_, index) => [spread[0][index], spread[1][index]]);
};

// A square with every image placed by `layout`. Clicking an image calls
// onChoose with its result.
const map = function (results, onChoose) {
  const square = document.createElement('div');
  square.className = 'embed-map';
  const side = Math.max(18, Math.min(64, Math.round(560 / Math.sqrt(results.length))));
  const places = layout(results.map(({ result }) => result));

  results.forEach((entry, index) => {
    const image = document.createElement('img');
    image.src = entry.item.url;
    image.loading = 'lazy';
    image.alt = '';
    image.title = entry.item.name;
    Object.assign(image.style, {
      width: `${side}px`,
      height: `${side}px`,
      left: `calc(${100 * places[index][0]}% - ${places[index][0] * side}px)`,
      top: `calc(${100 * places[index][1]}% - ${places[index][1] * side}px)`,
    });
    image.addEventListener('click', () => onChoose(entry));
    square.append(image);
  });
  return square;
};

// Two views of a set of embeddings, with buttons to move between them: a
// list, which the caller fills in, and the map, which is drawn the first
// time it is opened.
//
//   name, hint        the list's button, and the line of advice above it
//   mapHint           the line of advice above the map
//   onChoose(entry)   called when an image on the map is clicked
//   onMap(square)     called once the map has been drawn
//
// Returns { list, open }: the element for the list, and a function that
// shows the view named 'list' or 'map'.
export const twoViews = function (output, results, { name, hint, mapHint, onChoose, onMap }) {
  output.insertAdjacentHTML('beforeend', `
    <div class="tabs is-centered is-small is-toggle embed-views">
      <ul>
        <li class="is-active" data-view="list"><a>${name}</a></li>
        <li data-view="map"><a>Map</a></li>
      </ul>
    </div>
    <div data-view="list">
      <span class="pb-3"><strong>${hint}</strong></span>
    </div>
    <div data-view="map" hidden>
      <span class="pb-3"><strong>${mapHint}</strong></span>
    </div>`);
  const list = output.querySelector('div[data-view="list"]');
  const mapped = output.querySelector('div[data-view="map"]');
  const tabs = [...output.querySelectorAll('.embed-views li')];

  const open = function (view) {
    for (const tab of tabs) tab.classList.toggle('is-active', tab.dataset.view === view);
    list.hidden = view !== 'list';
    mapped.hidden = view !== 'map';
    if (view === 'map' && !mapped.querySelector('.embed-map')) {
      const square = map(results, onChoose);
      mapped.append(square);
      onMap?.(square);
    }
    output.scrollTop = 0;
  };
  for (const tab of tabs) tab.addEventListener('click', () => open(tab.dataset.view));
  return { list, open };
};

// images that come with their embeddings need no model
export const allStored = (items) => items.every((item) => item.precomputed);

// an embedding as a plain list of numbers, for stored/, and back
export const packEmbedding = (vector) => [...vector];
export const unpackEmbedding = (numbers) => Float32Array.from(numbers);

export default {
  annotate: embedImage,
  ready: allStored,
  pack: packEmbedding,
  unpack: unpackEmbedding,

  // Two views of the images. The first orders them by how alike they are
  // to one of them; clicking the number under another image orders them by
  // likeness to that one. The second is a map with similar images near each
  // other; clicking an image there shows the first view for that image.
  finish(output, results) {
    let grid;
    const sortBy = function (chosen) {
      const scores = results.map(({ result }) => similarity(result, chosen.result));
      grid = gallery(views.list, ranked(results, scores), {
        grid,
        highlightFirst: true,
        onScore: (item) => {
          output.scrollTop = 0;
          sortBy(results.find((entry) => entry.item === item));
        },
      });
    };

    const views = twoViews(output, results, {
      name: 'Most similar',
      hint: 'Click any number under one of the images to resort:',
      mapHint: 'Similar images are near each other. Click an image to see those most similar to it:',
      onChoose: (entry) => {
        sortBy(entry);
        views.open('list');
      },
    });
    sortBy(results[0]);
  },

  download: (results) => embeddingsFile(results),
};
