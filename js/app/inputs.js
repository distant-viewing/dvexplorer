// Turns every way of supplying data (examples, uploads, a URL, frames of a
// video) into the same thing: a list of items. An item is
//
//   { url, name, caption?, temporary? }
//
// url       where the data can be read from
// name      how the item is identified in the downloaded results
// caption   HTML shown under the item (only set for our own examples)
// temporary true when the url was created here and should be released later

import { siteUrl, fetchJson } from './site.js';

// How the upload dialog is set up for each kind of input.
export const INPUT_TYPES = {
  image: {
    accept: 'image/*',
    multiple: true,
    uploadLabel: 'Upload image file(s)…',
    instructions: 'Select one or more image files to upload.',
    url: true,
    video: true,
  },
};

// Inputs run automatically after a model loads, named in js/tools.js.
const shepherd = (file, note) => [{
  url: `img/fsac/${file}`,
  caption: 'Russell Lee, August 1942 <i>Shepherd with his horse and dog on ' +
    `Gravelly Range, Madison County, Montana</i>${note} ` +
    "<a href='https://www.loc.gov/pictures/collection/fsac/item/2017878800/' " +
    "target='_blank' rel='noopener noreferrer'>[link]</a>",
}];

export const STARTERS = {
  shepherd: shepherd('service-pnp-fsac-1a35000-1a35000-1a35022v.png', ''),
  shepherdCropped: shepherd('service-pnp-fsac-1a35000-1a35000-1a35022vcrop.png', ' (cropped)'),
};

// Paths in the example data were written relative to a page two folders
// down ('../../img/x.jpg'); make them relative to the top of the site.
const sitePath = (path) => path.replace(/^(\.\.?\/)+/, '');

export const itemsFromPaths = (entries) =>
  entries
    .filter(({ url }) => !url.endsWith('.json'))
    .map(({ url, caption }) => ({
      url: siteUrl(sitePath(url)),
      name: sitePath(url),
      caption,
    }));

// files whose type starts with `kind` ('image/', 'video/', ...)
export const itemsFromFiles = (files, kind) =>
  [...files]
    .filter((file) => file.type.startsWith(kind))
    .map((file) => ({ url: URL.createObjectURL(file), name: file.name, temporary: true }));

export const itemFromUrl = (url) => ({ url, name: url });

export const releaseItems = function (items) {
  for (const item of items) {
    if (item.temporary) URL.revokeObjectURL(item.url);
  }
};

// 75.5 -> '00:01:15.500'
export const formatTime = function (seconds) {
  const pad = (value, length = 2) => String(Math.floor(value)).padStart(length, '0');
  return `${pad(seconds / 3600)}:${pad((seconds % 3600) / 60)}:${pad(seconds % 60)}` +
    `.${pad((seconds % 1) * 1000, 3)}`;
};

const once = (target, event) =>
  new Promise((resolve) => target.addEventListener(event, resolve, { once: true }));

// One image item for every `interval` seconds of a video file.
export async function itemsFromVideo(file, interval) {
  const video = document.createElement('video');
  const source = URL.createObjectURL(file);
  video.muted = true;
  video.preload = 'auto';

  try {
    await new Promise((resolve, reject) => {
      video.addEventListener('loadeddata', resolve, { once: true });
      video.addEventListener('error', () => reject(new Error('This video could not be read.')), { once: true });
      video.src = source;
    });

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext('2d');

    const items = [];
    for (let i = 0; i * interval < video.duration; i++) {
      const seeked = once(video, 'seeked');
      video.currentTime = i * interval;
      await seeked;
      context.drawImage(video, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg'));
      items.push({
        url: URL.createObjectURL(blob),
        name: formatTime(i * interval),
        temporary: true,
      });
    }
    return items;
  } finally {
    URL.revokeObjectURL(source);
  }
}

// The example collections a tool can use, from info/examples.json.
export async function examplesFor(tool) {
  const kind = { 'image-corpus': 'image', audiovideo: 'video' }[tool.input] ?? tool.input;
  const all = await fetchJson('info/examples.json');

  return Object.entries(all)
    .filter(([key, example]) =>
      example.type === kind && (!tool.examples || tool.examples.includes(key)))
    .map(([key, example]) => ({
      key,
      title: example.title,
      description: example.description,
      thumbnail: siteUrl(sitePath(example.thm)),
      link: example.link,
      short: example.short,
      long: example.long,
    }));
}
