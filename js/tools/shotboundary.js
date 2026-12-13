// Finds the cuts in a video by comparing each frame with the one before it.
// No model is involved: a frame starts a new shot when a very small copy of
// it differs enough from the small copy of the previous frame.

import { player, timeline } from '../app/media.js';
import { colour } from '../app/views.js';
import { formatTime, once } from '../app/inputs.js';
import { toCsv, toZip } from '../app/download.js';

const FRAME_RATE = 30;   // frames looked at for every second of video
const WIDTH = 24;        // size of the small copies
const HEIGHT = 14;
const THRESHOLD = 24;    // mean difference per colour value (0-255) that makes a cut

const COLUMNS = ['start', 'end', 'score'];

// mean absolute difference between the colours of two small copies
const difference = function (a, b) {
  let total = 0;
  for (let i = 0; i < a.length; i += 4) {
    total += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
  }
  return total / (3 * (a.length / 4));
};

let thumbnails = [];   // object URLs made for the current output

export default {
  begin() {
    thumbnails.forEach((url) => URL.revokeObjectURL(url));
    thumbnails = [];
  },

  place(item, output) {
    const video = player(item, output);
    const strip = document.createElement('div');
    const result = document.createElement('ul');
    result.className = 'pt-4';
    const frames = document.createElement('div');
    output.append(strip, result, frames);
    return { video, strip, result, frames };
  },

  // Returns { duration, shots: [{ start, end, score, image }] }: times in
  // seconds, the size of the change that started the shot (0 for the first)
  // and the first frame of the shot as a PNG. Each shot is shown as soon as
  // it is found.
  async annotate(item, model, { slot, progress }) {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'auto';
    await new Promise((resolve, reject) => {
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('this video could not be read')), { once: true });
      video.src = item.url;
    });

    const small = new OffscreenCanvas(WIDTH, HEIGHT).getContext('2d', { willReadFrequently: true });
    const full = document.createElement('canvas');
    full.width = video.videoWidth;
    full.height = video.videoHeight;

    const total = Math.max(1, Math.floor(video.duration * FRAME_RATE));
    const shots = [];
    let previous = null;

    for (let frame = 0; frame < total; frame++) {
      const time = frame / FRAME_RATE;
      const seeked = once(video, 'seeked');
      video.currentTime = time;
      await seeked;
      if (Math.abs(video.currentTime - time) > 0.5) {
        throw new Error('this video does not allow moving to a chosen time');
      }

      small.drawImage(video, 0, 0, WIDTH, HEIGHT);
      const pixels = small.getImageData(0, 0, WIDTH, HEIGHT).data;
      const score = previous ? difference(pixels, previous) : 0;
      previous = pixels;

      if (frame === 0 || score > THRESHOLD) {
        if (shots.length > 0) shots.at(-1).end = time;
        full.getContext('2d').drawImage(video, 0, 0);
        const image = await new Promise((resolve) => full.toBlob(resolve, 'image/png'));
        shots.push({ start: time, end: video.duration, score, image });

        const url = URL.createObjectURL(image);
        thumbnails.push(url);
        slot.frames.insertAdjacentHTML('beforeend', `
          <div class="image-container">
            <div class="inner-image inner-image-shot">
              <img class="inner-image-img seek" data-timestamp="${time}" src="${url}"
                alt="" title="Play from here" />
            </div>
          </div>
          <span class="output-label">${formatTime(time)}</span>`);
      }
      progress((frame + 1) / total);
    }
    return { duration: video.duration, shots };
  },

  // the shots as a strip under the player, in two colours by turns, and
  // what they add up to
  show(slot, { duration, shots }) {
    slot.strip.replaceWith(timeline(slot.video, duration, [{
      name: '',
      parts: shots.map(({ start, end }, index) => ({
        start,
        end,
        title: `Shot ${index + 1}: ${formatTime(start)} \u2192 ${formatTime(end)}`,
        rgb: colour(index % 2 === 0 ? 1 : 3),
      })),
    }]));
    slot.result.innerHTML = `
      <li><strong>Total Shots</strong>:
        <span class="has-text-success">${shots.length}</span></li>
      <li><strong>Average Length</strong>:
        <span class="has-text-success">${(duration / shots.length).toFixed(2)} seconds</span></li>`;
  },

  // an archive with the first frame of every shot, named by its time in
  // milliseconds, and the table of shots
  async download(results) {
    const { shots } = results[0].result;
    const csv = toCsv(COLUMNS, shots.map(({ start, end, score }) => [start, end, score]));
    const files = shots.map(({ start, image }) => ({
      name: `${String(Math.round(start * 1000)).padStart(10, '0')}.png`,
      blob: image,
    }));
    files.push({ name: 'data.csv', blob: new Blob([csv], { type: 'text/csv' }) });
    return { name: 'data.zip', type: 'application/zip', content: await toZip(files) };
  },
};
