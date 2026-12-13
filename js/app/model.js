// The page's side of the model worker: turns each message exchange with
// js/app/worker.js into a promise.

export class Model {
  // onProgress receives the download progress reports while a model loads
  constructor(onProgress) {
    this.pending = new Map();
    this.nextId = 0;
    this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });

    this.worker.onmessage = ({ data }) => {
      if (data.type === 'progress') {
        onProgress(data.progress);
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

  // config: { task, model, dtype, engine }
  load(config) {
    return this.request('load', config);
  }

  run(input, options) {
    return this.request('run', { input, options });
  }
}
