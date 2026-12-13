import { gallery, ranked } from '../app/views.js';
import { similarity, embedImage, embeddingsFile } from './embed.js';

// SigLIP turns the likeness of an image and a text into the probability
// that the text describes the image with these two constants, which are
// part of the trained model (google/siglip2-base-patch16-224).
const LOGIT_SCALE = 112.668902;
const LOGIT_BIAS = -16.771725;

const probability = (image, text) =>
  1 / (1 + Math.exp(-(LOGIT_SCALE * similarity(image, text) + LOGIT_BIAS)));

let searches = {};   // every search of this run: text -> its embedding

export default {
  begin() {
    searches = {};
  },

  annotate: embedImage,

  // a search box and the images; a search orders the images by how well
  // the text describes them
  finish(output, results, { model }) {
    output.insertAdjacentHTML('beforeend', `
      <div class="control mx-6">
        <input class="input is-success" type="text" placeholder="search terms" />
      </div>`);
    const box = output.querySelector('input');
    const grid = gallery(output, results.map(({ item }) => ({ item })));

    box.addEventListener('keydown', async (event) => {
      const text = box.value.trim();
      if (event.key !== 'Enter' || text === '' || box.disabled) return;

      box.disabled = true;
      box.parentElement.classList.add('is-loading');
      try {
        searches[text] ??= await model.run(text, { kind: 'text' });
        const scores = results.map(({ result }) => probability(result, searches[text]));
        gallery(output, ranked(results, scores), { grid });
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
