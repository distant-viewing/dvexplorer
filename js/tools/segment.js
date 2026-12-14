import { imageCard, colour, maskCanvas, scoreBars } from '../app/views.js';
import { masksArchive } from '../app/download.js';
import { packMask, unpackMask } from '../app/stored.js';

const COLUMNS = ['path', 'label', 'proportion'];

export default {
  // the card gets one extra line, which names the segment under the pointer
  place(item, output) {
    const card = imageCard(item, output);
    card.status = document.createElement('p');
    card.status.className = 'has-text-success is-size-4 segment-status';
    card.root.querySelector('.image-container').after(card.status);
    return card;
  },

  // the result is [{ label, mask, proportion }], largest first, where
  // proportion is the share of the image that the segment covers
  async annotate(item, model) {
    const segments = await model.run(item.url);
    return segments
      .map(({ label, mask }) => ({
        label,
        mask,
        proportion: mask.data.reduce((count, value) => count + (value !== 0), 0) / mask.data.length,
      }))
      .sort((a, b) => b.proportion - a.proportion);
  },

  // the segments drawn over the image and listed under it; pointing at a
  // segment, in the image or in the list, picks it out in both
  show(card, segments) {
    const canvases = segments.map(({ mask }, index) => maskCanvas(mask, colour(index)));
    card.frame.append(...canvases);

    const { root, lines } = scoreBars('Predicted Segments', segments.map(
      ({ label, proportion }, index) => ({ label, score: proportion, rgb: colour(index) }),
    ));
    card.result.replaceChildren(root);

    // chosen: the index of the segment to pick out, or -1 for none
    const pick = function (chosen) {
      segments.forEach((segment, index) => {
        canvases[index].style.opacity = chosen === -1 ? '' : (index === chosen ? 0.8 : 0.1);
        lines[index].classList.toggle('is-picked', index === chosen);
      });
      card.status.textContent = chosen === -1 ? '—' : segments[chosen].label;
    };
    pick(-1);

    card.frame.addEventListener('mousemove', (event) => {
      const box = card.frame.getBoundingClientRect();
      const x = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 0.9999);
      const y = Math.min(Math.max((event.clientY - box.top) / box.height, 0), 0.9999);
      pick(segments.findIndex(({ mask }) =>
        mask.data[Math.floor(y * mask.height) * mask.width + Math.floor(x * mask.width)] !== 0));
    });
    card.frame.addEventListener('mouseleave', () => pick(-1));

    lines.forEach((line, index) => {
      line.addEventListener('mouseenter', () => pick(index));
      line.addEventListener('mouseleave', () => pick(-1));
    });
  },

  pack: (segments) => segments.map((segment) => ({ ...segment, mask: packMask(segment.mask) })),
  unpack: (segments) => segments.map((segment) => ({ ...segment, mask: unpackMask(segment.mask) })),

  download: (results) => masksArchive(
    COLUMNS,
    results.flatMap(({ item, result }) =>
      result.map(({ label, proportion }) => [item.name, label, proportion])),
    results.flatMap(({ item, result }) =>
      result.map(({ label, mask }) => ({ image: item.name, label, mask }))),
  ),
};
