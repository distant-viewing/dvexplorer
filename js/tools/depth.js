import { imageCard } from '../app/views.js';
import { toZip, archiveName, greyPng } from '../app/download.js';
import { packBlob, unpackBlob } from '../app/stored.js';

export default {
  place: imageCard,

  // the result is the depth map as a PNG file, in which white is closest
  annotate: async (item, model) => greyPng(await model.run(item.url)),

  // draw the depth map over the image; hovering fades it to show the image
  show(card, png) {
    const overlay = document.createElement('img');
    overlay.className = 'depth-overlay';
    overlay.alt = 'Depth map';
    overlay.src = URL.createObjectURL(png);
    overlay.addEventListener('load', () => URL.revokeObjectURL(overlay.src), { once: true });
    card.frame.append(overlay);
  },

  pack: packBlob,
  unpack: unpackBlob,

  async download(results) {
    const taken = new Set();
    const files = results.map(({ item, result }) => ({
      name: archiveName(item.name, 'png', taken),
      blob: result,
    }));
    return { name: 'depth_maps.zip', content: await toZip(files) };
  },
};
