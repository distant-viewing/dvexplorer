import { imageCard } from '../app/views.js';
import { toZip, archiveName } from '../app/download.js';

// depth: { data, width, height } with one brightness value per pixel
// (white is closest); returns it as a PNG file
const toPng = function ({ data, width, height }) {
  const pixels = new Uint8ClampedArray(4 * width * height);
  for (let i = 0; i < width * height; i++) {
    pixels[4 * i] = pixels[4 * i + 1] = pixels[4 * i + 2] = data[i];
    pixels[4 * i + 3] = 255;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
};

export default {
  place: imageCard,

  // the result is the depth map as a PNG file
  annotate: async (item, model) => toPng(await model.run(item.url)),

  // draw the depth map over the image; hovering fades it to show the image
  show(card, png) {
    const overlay = document.createElement('img');
    overlay.className = 'depth-overlay';
    overlay.alt = 'Depth map';
    overlay.src = URL.createObjectURL(png);
    overlay.addEventListener('load', () => URL.revokeObjectURL(overlay.src), { once: true });
    card.frame.append(overlay);
  },

  async download(results) {
    const taken = new Set();
    const files = results.map(({ item, result }) => ({
      name: archiveName(item.name, 'png', taken),
      blob: result,
    }));
    return { name: 'depth_maps.zip', content: await toZip(files) };
  },
};
