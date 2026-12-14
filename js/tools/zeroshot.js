import { gallery, ranked, enlarge } from '../app/views.js';
import {
  similarity, embedImage, embeddingsFile, twoViews, allStored, packEmbedding, unpackEmbedding,
} from './embed.js';

// SigLIP turns the likeness of an image and a text into the probability
// that the text describes the image with these two constants, which are
// part of the trained model (google/siglip2-base-patch16-224).
const LOGIT_SCALE = 112.668902;
const LOGIT_BIAS = -16.771725;

const probability = (image, text) =>
  1 / (1 + Math.exp(-(LOGIT_SCALE * similarity(image, text) + LOGIT_BIAS)));

let searches = {};   // every search of this run: text -> its embedding
let box = null;      // the search box of this run

// A search needs the model, to turn the words into an embedding; until it
// has loaded the box is greyed out and says so.
const openBox = function (model) {
  if (!box) return;
  box.disabled = !model;
  box.placeholder = model
    ? 'search terms'
    : 'Searching needs the model: click \u201cLoad Model\u201d to download it';
};

export default {
  begin() {
    searches = {};
  },

  annotate: embedImage,
  ready: allStored,
  pack: packEmbedding,
  unpack: unpackEmbedding,
  loaded: ({ model }) => openBox(model),

  // A search box and two views of the images. A search puts the images of
  // the first view in order of how well the text describes them, and on
  // the map of the second it fades the images that the text does not suit.
  finish(output, results, context) {
    output.insertAdjacentHTML('beforeend', `
      <div class="control mx-6">
        <input class="input is-success" type="text" />
      </div>`);
    box = output.querySelector('input');
    openBox(context.model);

    let scores = null;   // for each image, from the latest search
    let square = null;   // the map, once it has been drawn

    // the better a match, the more solid the image and the nearer the top
    const shade = function () {
      if (!square || !scores) return;
      const best = Math.max(...scores) || 1;
      [...square.children].forEach((image, index) => {
        const share = scores[index] / best;
        image.style.opacity = 0.12 + 0.88 * share ** 0.3;
        image.style.zIndex = Math.round(100 * share);
        image.title = `${results[index].item.name} (${(100 * scores[index]).toFixed(2)})`;
      });
    };

    const views = twoViews(output, results, {
      name: 'Best matches',
      hint: 'Type a description above and press Enter. The numbers are the chance, out of 100, that it describes the image:',
      mapHint: 'Similar images are near each other. After a search, the images that match it stand out:',
      onChoose: ({ item }) => enlarge(item),
      onMap: (drawn) => {
        square = drawn;
        shade();
      },
    });
    const grid = gallery(views.list, results.map(({ item }) => ({ item })));

    box.addEventListener('keydown', async (event) => {
      const text = box.value.trim();
      if (event.key !== 'Enter' || text === '' || box.disabled) return;

      box.disabled = true;
      box.parentElement.classList.add('is-loading');
      try {
        searches[text] ??= await context.model.run(text, { kind: 'text' });
        scores = results.map(({ result }) => probability(result, searches[text]));
        gallery(views.list, ranked(results, scores), { grid, bars: true });
        shade();
        output.scrollTop = 0;
      } catch (error) {
        console.error(error);
        box.classList.replace('is-success', 'is-danger');
      } finally {
        box.disabled = false;
        box.parentElement.classList.remove('is-loading');
        box.focus();
      }
    });
  },

  download: (results) => embeddingsFile(results, {
    text: Object.fromEntries(Object.entries(searches).map(([text, vector]) => [text, [...vector]])),
  }),
};
