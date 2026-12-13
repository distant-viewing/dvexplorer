// Shows the shots of the example videos. Nothing is worked out here: the
// shots were found ahead of time by the shot detector of the Distant
// Viewing Toolkit (the `dvt` Python module, which uses TransNet V2) and are
// kept in stored/shotboundary/ (see tests/shots.py). The page only cuts
// the first frame of each shot out of the video. It takes no uploads; the
// Python code linked from the page is the way to run the detector on other
// videos.

import { player, timeline } from '../app/media.js';
import { colour } from '../app/views.js';
import { formatTime, once } from '../app/inputs.js';
import { toCsv, toZip } from '../app/download.js';

const COLUMNS = ['start', 'end'];

let thumbnails = [];   // object URLs made for the current output

// The frame of the video at `url` at each of `times` (in seconds), as PNG
// files, handed to each(index, blob) as they are made.
const frames = async function (url, times, each) {
  const video = document.createElement('video');
  video.muted = true;
  video.preload = 'auto';
  await new Promise((resolve, reject) => {
    video.addEventListener('loadeddata', resolve, { once: true });
    video.addEventListener('error', () => reject(new Error('this video could not be read')), { once: true });
    video.src = url;
  });

  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  for (const [index, time] of times.entries()) {
    const seeked = once(video, 'seeked');
    video.currentTime = time;
    await seeked;
    canvas.getContext('2d').drawImage(video, 0, 0);
    each(index, await new Promise((resolve) => canvas.toBlob(resolve, 'image/png')));
  }
};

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
    const pictures = document.createElement('div');
    output.append(strip, result, pictures);
    return { video, strip, result, pictures };
  },

  // only the examples, whose shots are stored, can be shown
  annotate() {
    throw new Error('the shots of this video have not been worked out');
  },

  // The stored result is { duration, fps, shots: [{ start, end }] }, with
  // times in seconds. A copy is made, as show() adds each shot's picture.
  unpack: (stored) => ({ ...stored, shots: stored.shots.map((shot) => ({ ...shot })) }),

  // the shots as a strip under the player, in two colours by turns, what
  // they add up to, and the first frame of each
  async show(slot, { duration, fps, shots }, item) {
    slot.strip.replaceWith(timeline(slot.video, duration, [{
      name: '',
      parts: shots.map(({ start, end }, index) => ({
        start,
        end,
        title: `Shot ${index + 1}: ${formatTime(start)} → ${formatTime(end)}`,
        rgb: colour(index % 2 === 0 ? 1 : 3),
      })),
    }]));
    slot.result.innerHTML = `
      <li><strong>Total Shots</strong>:
        <span class="has-text-success">${shots.length}</span></li>
      <li><strong>Average Length</strong>:
        <span class="has-text-success">${(duration / shots.length).toFixed(2)} seconds</span></li>`;

    // half a frame past the start of a shot, to be sure of landing in it
    const times = shots.map(({ start }) => start + 0.5 / fps);
    await frames(item.url, times, (index, image) => {
      shots[index].image = image;
      const url = URL.createObjectURL(image);
      thumbnails.push(url);
      slot.pictures.insertAdjacentHTML('beforeend', `
        <div class="image-container">
          <div class="inner-image inner-image-shot">
            <img class="inner-image-img seek" data-timestamp="${shots[index].start}" src="${url}"
              alt="" title="Play from here" />
          </div>
        </div>
        <span class="output-label">${formatTime(shots[index].start)}</span>`);
    });
  },

  // an archive with the first frame of every shot, named by its time in
  // milliseconds, and the table of shots
  async download(results) {
    const { shots } = results[0].result;
    const csv = toCsv(COLUMNS, shots.map(({ start, end }) => [start, end]));
    const files = shots.map(({ start, image }) => ({
      name: `${String(Math.round(start * 1000)).padStart(10, '0')}.png`,
      blob: image,
    }));
    files.push({ name: 'data.csv', blob: new Blob([csv], { type: 'text/csv' }) });
    return { name: 'data.zip', type: 'application/zip', content: await toZip(files) };
  },
};
