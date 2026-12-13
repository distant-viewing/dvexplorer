// Runs the model away from the page so the page stays responsive.
// Each message is a request { id, type, ... } and gets exactly one reply,
// { id, type: 'done', result } or { id, type: 'error', message }. While a
// model loads, { type: 'progress', progress } messages are sent as well.

import { pipeline } from '../extern/transformers.min.js';

let model = null;
let task = null;

// Some tasks return images or tensors wrapped in library objects. Reduce
// those to plain { data, width, height, channels } before sending them.
const plainImage = ({ data, width, height, channels }) => ({ data, width, height, channels });

const SIMPLIFY = {
  'depth-estimation': (output) => plainImage(output.depth),
  'image-segmentation': (output) =>
    output.map(({ label, score, mask }) => ({ label, score, mask: plainImage(mask) })),
};

const requests = {
  async load({ task: taskName, model: name, dtype }) {
    task = taskName;
    model = await pipeline(task, name, {
      dtype,
      device: 'wasm',
      progress_callback: (progress) => postMessage({ type: 'progress', progress }),
    });
  },

  async run({ input, options }) {
    if (model === null) throw new Error('The model has not been loaded.');
    const output = await model(input, options);
    return SIMPLIFY[task] ? SIMPLIFY[task](output) : output;
  },
};

onmessage = async ({ data }) => {
  try {
    const result = await requests[data.type](data);
    postMessage({ id: data.id, type: 'done', result });
  } catch (error) {
    postMessage({ id: data.id, type: 'error', message: error?.message ?? String(error) });
  }
};
