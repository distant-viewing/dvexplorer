// Records what a page produces so that a rewrite can be compared against it.
//
// On a tool page, from the browser console (site served by tests/serve.py):
//
//   (await import('/dvexplorer/tests/snapshot.js')).start()
//
//
// The page must have been opened with ?live in its address, so that it
// shows what the model gives and not the results kept in stored/. The script
// loads the model, waits for the starter example (or, if the page has no
// starter, runs an example from the list: the first, or the one at the index
// given as start({ example: 2 })), clicks Download Output
// with the file save intercepted, and posts a summary to the server, which
// writes it to tests/baseline/<page>.json. The summary is also left in
// window.__snap, whose `status` goes from 'running' to 'done', 'timeout'
// or 'error'.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (id) => document.getElementById(id);

const until = async function (test, timeoutMs) {
  const start = performance.now();
  while (!test()) {
    if (performance.now() - start > timeoutMs) return false;
    await sleep(100);
  }
  return true;
};

const count = (root, selector) => root.querySelectorAll(selector).length;

const describeBlob = async function (blob) {
  const info = { type: blob.type, size: blob.size };
  if (/text|json|csv/.test(blob.type)) {
    const text = await blob.text();
    info.lines = text.split('\n').length;
    info.head = text.slice(0, 600);
  }
  return info;
};

const describeOutput = function () {
  const output = $('annotation-output');
  const text = output.innerText.replace(/\n{2,}/g, '\n').trim();
  return {
    textLength: text.length,
    textHead: text.slice(0, 1500),
    elements: Object.fromEntries(
      ['img', 'canvas', 'svg', 'video', 'audio', 'input', 'select', 'table']
        .map((tag) => [tag, count(output, tag)]),
    ),
    options: $('annotation-options').innerText.trim(),
  };
};

const run = async function (snap, timeoutMs, example) {
  // keep what Download Output saves, instead of saving it
  const made = new Map();   // address -> Blob, for every address created
  const saved = [];
  const createObjectURL = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (obj) => {
    const url = createObjectURL(obj);
    if (obj instanceof Blob) made.set(url, obj);
    return url;
  };
  const anchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download')) {
      snap.downloadNames.push(this.download);
      if (made.has(this.href)) saved.push(made.get(this.href));
      return;
    }
    anchorClick.call(this);
  };

  // (the Shot Boundary page only ever shows stored results)
  const finished = () => /Finished|Showing/.test($('time-label').textContent);
  const idle = () => !$('annotation-example').classList.contains('is-loading');

  // Load the model (pages without one have no button for it) and see
  // whether the page starts a run by itself.
  const t0 = performance.now();
  const load = $('annotation-load');
  if (load) {
    load.click();
    const loaded = () => load.disabled && !load.classList.contains('is-loading');
    // a model that cannot be loaded leaves a message and the button as it was
    const stuck = () => !load.disabled && !load.classList.contains('is-loading');
    if (!(await until(() => loaded() || stuck(), timeoutMs))) return 'timeout';
    if (stuck()) {
      snap.errors.push($('annotation-hint').innerText.trim());
      return 'error';
    }
  }
  snap.loadSeconds = +((performance.now() - t0) / 1000).toFixed(1);
  await sleep(1500);
  snap.autoRun = finished() || !idle();

  if (!snap.autoRun) {
    $('annotation-example').click();
    const first = () => {
      const article = document.querySelectorAll('#example-body article')[example];
      return article ? article.querySelector('.btn-use-it') : null;
    };
    if (!(await until(() => first() !== null, 10000))) return 'no-example';
    snap.example = first().closest('article')
      .querySelector('.example-par').innerText.split('\n')[0];
    first().click();
  }

  if (!(await until(finished, timeoutMs))) return 'timeout';
  snap.totalSeconds = +((performance.now() - t0) / 1000).toFixed(1);
  snap.timeLabel = $('time-label').textContent.trim();
  await sleep(500);

  snap.output = describeOutput();

  $('annotation-download').click();
  await until(() => saved.length > 0, 20000);
  snap.downloads = await Promise.all(saved.map(describeBlob));
  return 'done';
};

export async function start({ timeoutMs = 300000, example = 0 } = {}) {
  const page = location.pathname.split('/').filter(Boolean).pop();
  const snap = { page, status: 'running', errors: [], downloadNames: [] };
  window.__snap = snap;
  window.addEventListener('error', (e) => snap.errors.push(e.message));
  window.addEventListener('unhandledrejection', (e) => {
    snap.errors.push(String(e.reason));
  });

  let status;
  try {
    status = await run(snap, timeoutMs, example);
  } catch (error) {
    status = 'error';
    snap.errors.push(String(error));
  }
  if (status !== 'done' && $('annotation-output')) {
    snap.output = describeOutput();
  }
  snap.status = status;

  await fetch(`/dvexplorer/__snapshot/${page}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snap),
  });
  return snap;
}
