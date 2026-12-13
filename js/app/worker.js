// Runs the model away from the page so the page stays responsive.
// Each message is a request { id, type, ... } and gets exactly one reply,
// { id, type: 'done', result } or { id, type: 'error', message }. While a
// model loads, { type: 'progress', progress } messages are sent as well.
//
// How a model is loaded and run is decided by an "engine", a file in
// js/app/engines/ that exports load(config, onProgress), returning whatever
// it needs to keep, and run(state, input, options). Tools use the 'pipeline'
// engine unless js/tools.js names another.

let engine = null;
let state = null;

const requests = {
  async load(config) {
    engine = await import(`./engines/${config.engine ?? 'pipeline'}.js`);
    state = await engine.load(config, (progress) => postMessage({ type: 'progress', progress }));
  },

  async run({ input, options }) {
    if (state === null) throw new Error('The model has not been loaded.');
    return engine.run(state, input, options);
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
