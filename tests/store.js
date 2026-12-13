// Works out the results that are kept in stored/, which let a page show its
// examples before the model is loaded (see js/app/stored.js). Run it again
// after changing a model, or the examples will show the old model's results.
//
// From the console of any page of the local site (served by tests/serve.py):
//
//   const { store } = await import('/dvexplorer/tests/store.js'); await store();
//
// Every tool page is opened in a hidden frame with ?live, its model is
// loaded, and each example is run for every choice of the tool's controls
// that is to be stored. The server writes the results to
// stored/<tool>/<key>.json. store(['classify', 'find']) does only those
// pages, and store(undefined, { missing: true }) only the examples that
// have no file yet. The result (also in window.__stored) lists what was written, in
// bytes, and anything that went wrong.

import { PAGES } from '../js/tools.js';
import { isStored } from '../js/app/stored.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const until = async function (test, timeoutMs = 3600000) {
  const start = performance.now();
  while (!test()) {
    if (performance.now() - start > timeoutMs) throw new Error('timed out');
    await wait(100);
  }
};

// numbers are kept to six digits, which is more than any page shows
const toJson = (value) => JSON.stringify(
  value,
  (key, entry) => (typeof entry === 'number' && !Number.isInteger(entry)
    ? Number(entry.toPrecision(6)) : entry),
);

const storePage = async function (tool, report, missing) {
  const frame = document.createElement('iframe');
  frame.style.cssText =
    'position:fixed;left:0;top:0;width:1200px;height:800px;opacity:0.01;pointer-events:none';
  frame.src = `/dvexplorer/pages/${tool.id}/?live`;
  document.body.append(frame);
  await new Promise((resolve) => frame.addEventListener('load', resolve));

  try {
    const page = frame.contentWindow;
    const script = page.document.createElement('script');
    script.type = 'module';
    script.textContent =
      "import { current } from '/dvexplorer/js/app/tool.js'; window.__current = current;";
    page.document.body.append(script);
    await until(() => page.__current?.impl, 20000);
    const current = page.__current;
    const { impl, context } = current;

    // pages without a model have no button for one
    const load = page.document.getElementById('annotation-load');
    if (load) {
      load.click();
      await until(() => context.model !== null);
    }
    await wait(500);
    await until(() => !current.busy());

    await until(() => page.document.querySelector('#example-body [data-key]'), 20000);
    const buttons = [...page.document.querySelectorAll('#example-body [data-key]')];
    const keys = [
      ...(tool.starter ? ['starter'] : []),
      ...buttons.map((button) => button.dataset.key),
    ].filter((key) => isStored(tool, key));

    for (const key of keys) {
      if (missing) {
        const there = await fetch(`/dvexplorer/stored/${tool.id}/${key}.json`, { headers: { Range: 'bytes=0-0' } });
        if (there.ok) continue;
      }
      const file = { model: tool.model ?? null, items: null, variants: {} };
      const variants = impl.variants?.(key) ?? [''];
      for (const [index, variant] of variants.entries()) {
        impl.setVariant?.(variant);
        // the starter is still the page's input, as it comes first
        if (key === 'starter' || index > 0) {
          await context.rerun();
        } else {
          buttons.find((button) => button.dataset.key === key).click();
          await until(() => !current.busy());
        }
        if (current.results().length !== current.items().length) {
          throw new Error(`${key}: ${current.items().length - current.results().length} inputs failed`);
        }
        file.items = current.items().map((item) => item.name);
        file.variants[variant] = await Promise.all(
          current.results().map(({ result }) => impl.pack?.(result) ?? result),
        );
      }

      const body = toJson(file);
      const response = await fetch(`/dvexplorer/__stored/${tool.id}/${key}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      if (!response.ok) throw new Error(`${key}: could not be written (${response.status})`);
      report[`${tool.id}/${key}`] = body.length;
    }
  } catch (error) {
    report[`${tool.id} FAILED`] = String(error);
  } finally {
    frame.remove();
  }
};

export async function store(ids, { missing = false } = {}) {
  const report = (window.__stored = {});
  const tools = PAGES.filter((page) =>
    page.kind === 'tool' && page.stored === undefined && (!ids || ids.includes(page.id)));
  for (const tool of tools) await storePage(tool, report, missing);
  report.finished = true;
  return report;
}
