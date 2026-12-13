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

export default {
  annotate: embedImage,

  // the images ordered by how alike they are to the first one; clicking the
  // number under another image orders them by likeness to that one
  finish(output, results) {
    output.insertAdjacentHTML('beforeend',
      '<span class="pb-3"><strong>Click any number under one of the images to resort:</strong></span>');

    let grid;
    const sortBy = function (chosen) {
      const scores = results.map(({ result }) => similarity(result, chosen.result));
      grid = gallery(output, ranked(results, scores), {
        grid,
        highlightFirst: true,
        onScore: (item) => {
          output.scrollTop = 0;
          sortBy(results.find((entry) => entry.item === item));
        },
      });
    };
    sortBy(results[0]);
  },

  download: (results) => embeddingsFile(results),
};
