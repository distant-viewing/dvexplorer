// The page's side of the model worker: turns each message exchange with
// js/app/worker.js into a promise.

export class Model {
  // onProgress receives the download progress reports while a model loads
  constructor(onProgress) {
    this.onProgress = onProgress;
    this.pending = new Map();
    this.nextId = 0;
    this.start();
  }

  // start a worker, replacing the current one if there is one
  start() {
    this.worker?.terminate();
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

    this.worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        this.onProgress(data.progress);
        return;
      }
      const { resolve, reject } = this.pending.get(data.id);
      this.pending.delete(data.id);
      if (data.type === 'done') resolve(data.result);
      else reject(new Error(data.message));
    };

    // the worker itself failed (for example its script could not be loaded)
    this.worker.onerror = (event) => {
      for (const { reject } of this.pending.values()) {
        reject(new Error(event.message || 'The model worker stopped unexpectedly.'));
      }
      this.pending.clear();
    };
  }

  request(type, payload) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, type, ...payload });
    });
  }

  // config: { task, model, dtype, gpu, engine }, as in js/tools.js. Afterwards
  // `device` says where the model runs: 'webgpu' or 'wasm'.
  // If the model cannot be loaded on the graphics card, it is loaded for
  // the processor in a new worker, as the failure can leave the old one
  // unable to load anything.
  async load(config) {
    try {
      ({ device: this.device } = await this.request('load', config));
    } catch (error) {
      if (!config.gpu) throw error;
      console.warn('Loading on WebGPU failed; using WebAssembly instead.', error);
      this.start();
      ({ device: this.device } = await this.request('load', { ...config, gpu: false }));
    }
  }

  run(input, options) {
    return this.request('run', { input, options });
  }
}
