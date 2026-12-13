// Runs the model away from the page so the page stays responsive.
// Each message is a request { id, type, ... } and gets exactly one reply,
// { id, type: 'done', result } or { id, type: 'error', message }. While a
// model loads, { type: 'progress', progress } messages are sent as well.

import { pipeline } from '../extern/transformers.min.js';

let model = null;

const requests = {
  async load({ task, model: name, dtype }) {
    model = await pipeline(task, name, {
      dtype,
      device: 'wasm',
      progress_callback: (progress) => postMessage({ type: 'progress', progress }),
    });
  },

  async run({ input, options }) {
    if (model === null) throw new Error('The model has not been loaded.');
    return model(input, options);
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
