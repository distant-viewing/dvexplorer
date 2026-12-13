// Results worked out ahead of time, so that an example can be shown, and its
// output downloaded, without loading the model. They are in
//
//   stored/<tool>/<key>.json
//
// where <key> is 'starter' for the example a page opens with, and otherwise
// an example collection and set, such as 'met-short'. Each file is
//
//   { model, items: [name, ...], variants: { <variant>: [result, ...] } }
//
// with the names of the inputs in order, and for every choice of the
// tool's own controls that was stored (its "variant": '' when the tool has
// none) a result for each input. The files are written by tests/store.js;
// run it again after changing a model. See README.md.

import { fetchJson } from './site.js';

// Which runs have stored results. Tools without a model need none. The
// long example sets are stored only for tools that say stored: 'all' in
// js/tools.js, as for the others the files would be very large. For the
// tools marked `precomputed` the long sets, one of which is also what the
// page opens with, come with their own results, so only the short sets are
// stored here.
export const isStored = function (tool, key) {
  if (!tool.model || key === null) return false;
  if (tool.precomputed) return key.endsWith('-short');
  return tool.stored === 'all' || !key.endsWith('-long');
};

// The stored results for a run of `items`, or null when there are none or
// they are for other inputs.
export async function loadStored(tool, key, items) {
  if (!isStored(tool, key)) return null;
  try {
    const stored = await fetchJson(`stored/${tool.id}/${key}.json`);
    const same = stored.items.length === items.length &&
      stored.items.every((name, index) => name === items[index].name);
    return same ? stored : null;
  } catch {
    return null;
  }
}

// ---- forms in which results that are not plain numbers and text are kept --

// An outline, { data, width, height } with 0 for the pixels outside, as the
// lengths of its runs of pixels outside and inside, in turn, starting with
// those outside.
export const packMask = function ({ data, width, height }) {
  const runs = [];
  let inside = false;
  let length = 0;
  let value = 1;
  for (let i = 0; i < data.length; i++) {
    if ((data[i] !== 0) !== inside) {
      runs.push(length);
      inside = !inside;
      length = 0;
    }
    if (data[i] !== 0) value = data[i];
    length += 1;
  }
  runs.push(length);
  return { width, height, value, runs };
};

export const unpackMask = function ({ width, height, value, runs }) {
  const data = new Uint8Array(width * height);
  let at = 0;
  runs.forEach((length, index) => {
    if (index % 2 === 1) data.fill(value, at, at + length);
    at += length;
  });
  return { data, width, height };
};

// a file (Blob) as text that can be kept in JSON, and back
export const packBlob = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});

export const unpackBlob = async (text) => (await fetch(text)).blob();
