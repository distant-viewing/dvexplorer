// Turns every way of supplying data (examples, uploads, a URL, frames of a
// video) into the same thing: a list of items. An item is
//
//   { url, name, caption?, temporary?, precomputed? }     images, video, audio
//   { text, name }                                        text
//
// url       where the data can be read from
// text      the text itself: one item for every line of a text file
// name      how the item is identified in the downloaded results (for text,
//           the file the line came from)
// caption   HTML shown under the item (only set for our own examples)
// temporary true when the url was created here and should be released later
// precomputed  a result for this item that was stored in a .json file
//
// Stored results are .json files of the form { image: { name: result } },
// which is also what the tools that can read them offer as their download.

import { siteUrl, fetchJson } from './site.js';

// How the upload dialog is set up for each kind of input.
export const INPUT_TYPES = {
  image: {
    files: 'image/',
    accept: 'image/*',
    multiple: true,
    uploadLabel: 'Upload image file(s)…',
    instructions: 'Select one or more image files to upload.',
    url: true,
    video: true,
  },
  // a set of images that is looked at as a whole
  'image-corpus': {
    files: 'image/',
    accept: 'image/*,.json',
    multiple: true,
    uploadLabel: 'Upload image file(s)…',
    instructions: 'Select one or more image files to upload.',
    url: false,
    video: true,
  },
  video: {
    files: ['video/'],
    accept: 'video/*',
    multiple: false,
    uploadLabel: 'Upload video file…',
    instructions: 'Select a video file to upload.',
    url: false,
    video: false,
  },
  // a recording with sound, as a video or audio file
  audiovideo: {
    files: ['video/', 'audio/'],
    accept: 'video/*,audio/*',
    multiple: false,
    uploadLabel: 'Upload video or audio file…',
    instructions: 'Select a video or audio file to upload.',
    url: false,
    video: false,
  },
  // a text file, of which every line is one input
  text: {
    lines: true,
    accept: '.txt,text/plain',
    multiple: false,
    uploadLabel: 'Upload text file…',
    instructions: 'Select a text file to upload, with one entry on each line.',
    url: false,
    video: false,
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
  movieQuote: [{ url: 'text/afismall.txt' }],
  movieQuoteMasked: [{ url: 'text/afimasksmall.txt' }],
  movieReview: [{ url: 'text/amazonsmall.txt' }],
};

// Paths in the example data were written relative to a page two folders
// down ('../../img/x.jpg'); make them relative to the top of the site.
const sitePath = (path) => path.replace(/^(\.\.?\/)+/, '');

// give each item the stored result that has its name, if there is one
const addPrecomputed = function (items, stored, nameOf = (name) => name) {
  const byName = new Map(
    stored.flatMap((data) => Object.entries(data?.image ?? {}))
      .map(([name, result]) => [nameOf(name), result]),
  );
  for (const item of items) {
    if (byName.has(item.name)) item.precomputed = byName.get(item.name);
  }
};

const isJson = (name) => name.toLowerCase().endsWith('.json');

// one item for every line of a text that is not empty
const itemsFromText = (text, name) =>
  text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((line) => ({ text: line, name }));

// entries: [{ url, caption }] as listed in info/examples.json. `tool` is the
// tool's entry in js/tools.js: for text tools the files are read and split
// into lines, and with `precomputed` the results stored in the .json files
// of the list are attached.
export async function itemsFromPaths(entries, { input, precomputed = false } = {}) {
  if (INPUT_TYPES[input]?.lines) {
    const texts = await Promise.all(entries.map(async ({ url }) => {
      const response = await fetch(siteUrl(sitePath(url)));
      if (!response.ok) throw new Error(`Could not load ${sitePath(url)} (${response.status})`);
      return itemsFromText(await response.text(), sitePath(url));
    }));
    return texts.flat();
  }

  const items = entries
    .filter(({ url }) => !isJson(url))
    .map(({ url, caption }) => ({
      url: siteUrl(sitePath(url)),
      name: sitePath(url),
      caption,
    }));

  if (precomputed) {
    const stored = await Promise.all(
      entries.filter(({ url }) => isJson(url)).map(({ url }) => fetchJson(sitePath(url))),
    );
    addPrecomputed(items, stored, sitePath);
  }
  return items;
}

// The files chosen in the upload dialog that suit the tool: for text tools
// the lines of the files; otherwise the files whose type matches, with any
// results stored in .json files attached when the tool is `precomputed`.
export async function itemsFromFiles(files, { input, precomputed = false }) {
  const type = INPUT_TYPES[input];
  if (type.lines) {
    const texts = await Promise.all(
      files.map(async (file) => itemsFromText(await file.text(), file.name)),
    );
    return texts.flat();
  }

  const items = files
    .filter((file) => [type.files].flat().some((prefix) => file.type.startsWith(prefix)))
    .map((file) => ({ url: URL.createObjectURL(file), name: file.name, temporary: true }));

  if (precomputed) {
    const stored = await Promise.all(
      files.filter((file) => isJson(file.name))
        .map((file) => file.text().then(JSON.parse).catch(() => null)),
    );
    addPrecomputed(items, stored);
  }
  return items;
}

// The items a tool runs by itself once its model has loaded.
export async function starterItems(tool) {
  if (tool.starter in STARTERS) return itemsFromPaths(STARTERS[tool.starter], tool);
  const [key, set] = tool.starter.split('/');
  const examples = await fetchJson('info/examples.json');
  return itemsFromPaths(examples[key][set], tool);
}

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

export const once = (target, event) =>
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
      long: tool.longSets === false ? undefined : example.long,
    }));
}
