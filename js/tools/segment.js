import { imageCard, colour } from '../app/views.js';
import { escapeHtml } from '../app/site.js';

// mask: { data, width, height } where a pixel is 0 outside the segment;
// returns a canvas with the segment filled in the given colour
const maskCanvas = function (mask, [red, green, blue]) {
  const canvas = document.createElement('canvas');
  canvas.className = 'segment-canvas';
  canvas.width = mask.width;
  canvas.height = mask.height;

  const context = canvas.getContext('2d');
  const image = context.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    if (mask.data[i] !== 0) image.data.set([red, green, blue, 255], 4 * i);
  }
  context.putImageData(image, 0, 0);
  return canvas;
};

export default {
  // the card gets one extra line, which names the segment under the pointer
  place(item, output) {
    const card = imageCard(item, output);
    card.status = document.createElement('p');
    card.status.className = 'has-text-success is-size-4 segment-status';
    card.root.querySelector('.image-container').after(card.status);
    return card;
  },

  // the result is [{ label, mask, proportion }], where proportion is the
  // share of the image that the segment covers
  async annotate(item, model) {
    const segments = await model.run(item.url);
    return segments.map(({ label, mask }) => ({
      label,
      mask,
      proportion: mask.data.reduce((count, value) => count + (value !== 0), 0) / mask.data.length,
    }));
  },

  show(card, segments) {
    const canvases = segments.map(({ mask }, index) => maskCanvas(mask, colour(index)));
    card.frame.append(...canvases);
    card.status.textContent = '—';

    // highlight the segment under the pointer and name it
    card.frame.addEventListener('mousemove', (event) => {
      const box = card.frame.getBoundingClientRect();
      const x = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 0.9999);
      const y = Math.min(Math.max((event.clientY - box.top) / box.height, 0), 0.9999);

      segments.forEach(({ label, mask }, index) => {
        const pixel = Math.floor(y * mask.height) * mask.width + Math.floor(x * mask.width);
        const inside = mask.data[pixel] !== 0;
        canvases[index].style.opacity = inside ? 0.8 : 0.1;
        if (inside) card.status.textContent = label;
      });
    });

    card.frame.addEventListener('mouseleave', () => {
      for (const canvas of canvases) canvas.style.opacity = '';
      card.status.textContent = '—';
    });

    const parts = [...segments]
      .sort((a, b) => b.proportion - a.proportion)
      .map(({ label, proportion }) =>
        `<span class="has-text-success">${escapeHtml(label)}</span> ` +
        `(${(100 * proportion).toFixed(2)}%)`);
    card.result.innerHTML = `<strong>Predicted Segments</strong>: ${parts.join('; ')}`;
  },

  columns: ['path', 'label', 'proportion'],
  rows: (item, segments) =>
    [...segments]
      .sort((a, b) => b.proportion - a.proportion)
      .map(({ label, proportion }) => [item.name, label, proportion]),
};
