// Runs tests/snapshot.js on every tool page, one after another, each in a
// hidden frame. From the console of any page of the local site:
//
//   const { run } = await import('/dvexplorer/tests/all.js'); await run();
//
// The result (also in window.__all) says how each page ended; the snapshots
// themselves are written to tests/baseline/ for `git diff`.
//
// run(['classify', 'object']) runs only those pages, and
// run(undefined, { processor: true }) runs every page with its model kept
// off the graphics card, as on a computer without one. (Its numbers differ
// a little from the baselines, which were made with a graphics card.)

import { PAGES } from '../js/tools.js';

// pages with nothing to run on their own use this example from their list
const EXAMPLE = { transcription: 2, diarization: 2 };

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const TOOLS = PAGES.filter((page) => page.kind === 'tool').map((page) => page.id);

export async function run(ids = TOOLS, { processor = false } = {}) {
  const all = (window.__all = {});
  for (const id of ids) {
    const frame = document.createElement('iframe');
    frame.style.cssText =
      'position:fixed;left:0;top:0;width:1200px;height:800px;opacity:0.01;pointer-events:none';
    // ?live: show what the model gives, not the results kept in stored/
    frame.src = `/dvexplorer/pages/${id}/?live${processor ? '&processor' : ''}`;
    document.body.append(frame);
    await new Promise((resolve) => frame.addEventListener('load', resolve));
    await wait(800);

    const page = frame.contentWindow;
    const script = page.document.createElement('script');
    script.type = 'module';
    script.textContent =
      `import { start } from '/dvexplorer/tests/snapshot.js'; start(${JSON.stringify({ example: EXAMPLE[id] ?? 0 })});`;
    page.document.body.append(script);

    for (let i = 0; i < 3000 && (!page.__snap || page.__snap.status === 'running'); i++) await wait(200);
    await wait(500);
    all[id] = page.__snap
      ? [page.__snap.status, ...page.__snap.errors,
          page.document.getElementById('model-device')?.textContent.trim(),
          page.document.getElementById('time-label').textContent].filter(Boolean).join(' | ')
      : 'did not start';
    frame.remove();
  }
  return all;
}
