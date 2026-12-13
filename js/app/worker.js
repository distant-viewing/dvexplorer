// Runs the model away from the page so the page stays responsive.
// Each message is a request { id, type, ... } and gets exactly one reply,
// { id, type: 'done', result } or { id, type: 'error', message }. While a
// model loads, { type: 'progress', progress } messages are sent as well.
//
// How a model is loaded and run is decided by an "engine", a file in
// js/app/engines/ that exports load(config, onProgress), returning whatever
// it needs to keep, and run(state, input, options). Tools use the 'pipeline'
// engine unless js/tools.js names another.

//
// A model runs on the graphics card (WebGPU) when the browser offers one
// and the tool allows it, and otherwise on the processor (WebAssembly),
// which is slower but works everywhere. On the graphics card the model is
// loaded at the precision the tool names in `gpu`; on the processor in its
// smaller `dtype` form. If loading on the graphics card fails, the page
// starts a new worker with `gpu` off (see js/app/model.js).

let engine = null;
let state = null;
let config = null;
let device = null;   // 'webgpu' or 'wasm', once a model is loaded

const onProgress = (progress) => postMessage({ type: 'progress', progress });

const hasGpu = async function () {
  try {
    return Boolean(await navigator.gpu?.requestAdapter());
  } catch {
    return false;
  }
};

const loadOn = async function (target) {
  const dtype = target === 'webgpu' ? config.gpu : config.dtype;
  state = await engine.load({ ...config, device: target, dtype }, onProgress);
  device = target;
};

const requests = {
  // replies with { device } : where the model ended up
  async load(settings) {
    config = settings;
    state = null;
    engine = await import(`./engines/${config.engine ?? 'pipeline'}.js`);

    await loadOn(config.gpu && await hasGpu() ? 'webgpu' : 'wasm');
    return { device };
  },

  async run({ input, options }) {
    if (state === null) throw new Error('The model has not been loaded.');
    return engine.run(state, input, options);
  },
};

// Requests are answered one at a time, in the order they arrive: a model
// cannot start on a second input while it is busy with the first.
let last = Promise.resolve();

onmessage = ({ data }) => {
  last = last.then(async () => {
    try {
      const result = await requests[data.type](data);
      postMessage({ id: data.id, type: 'done', result });
    } catch (error) {
      postMessage({ id: data.id, type: 'error', message: error?.message ?? String(error) });
    }
  });
};
