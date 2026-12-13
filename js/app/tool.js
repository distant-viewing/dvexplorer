// Runs a tool page. Everything the tools have in common lives here: loading
// the model, collecting inputs, running them one at a time, progress, errors
// and the download. What is specific to a tool lives in js/tools/<id>.js,
// whose default export provides:
//
//   columns, rows(item, result)   the CSV download: column names and the
//                         rows (arrays of values) each result contributes
//
// then, for tools that show each input with its own result:
//
//   place(item, output)   add the item to the output area before it is
//                         processed; returns a "slot" with a `result` element
//   show(slot, result, item)   display the result for the item (may be async)
//
// or, for tools that show all the inputs together:
//
//   finish(output, results, context)   build the display once every input
//                         has been processed; results is [{ item, result }]
//
// and optionally:
//
//   setup(context)        called once when the page opens
//   begin(context)        called at the start of every run (may be async)
//   loaded(context)       called once the model has loaded
//   ready(items)          true when these items can be run without the
//                         model (for example, their results came with them)
//   annotate(item, model, { slot, progress })   compute the result (default:
//                         run the model on the item's text or url with the
//                         tool's `options`). `slot` is what place() returned
//                         and progress(fraction) reports how far along a
//                         long computation is, from 0 to 1
//   download(results)     build the download instead of a CSV; returns
//                         { name, type, content }
//
// and, for the results of examples that are kept in stored/ so that they can
// be shown before the model is loaded (see js/app/stored.js):
//
//   variant()             the tool's own controls as a string, when the
//                         result depends on them
//   setVariant(variant)   set the controls from such a string
//   variants(key)         the variants to store for an example
//   pack(result), unpack(stored)   to and from a form that JSON can hold,
//                         when the result is not that already (may be async)
//
// `context` is { model, options, output, run, rerun, askForModel }: the
// loaded model (null when there is none, or not yet), the empty area under
// the buttons for the tool's own controls, the output area, a function that
// starts a run on a list of items, one that runs the current inputs again,
// and one that tells the visitor that what they asked for needs the model.

import { buildPage, openDialog, closeDialogs } from './layout.js';
import { fetchText, escapeHtml } from './site.js';
import { toHtml, introduction } from './markdown.js';
import { Model } from './model.js';
import { toCsv, saveFile } from './download.js';
import { loadStored } from './stored.js';
import {
  INPUT_TYPES, starterItems, examplesFor, itemsFromPaths, itemsFromFiles,
  itemFromUrl, itemsFromVideo, releaseItems,
} from './inputs.js';

const $ = (id) => document.getElementById(id);

// Adding ?processor to a page's address keeps its model off the graphics
// card: for computers on which the graphics card gives trouble, and for
// testing what visitors without one will see.
const PARAMETERS = new URLSearchParams(location.search);
const PROCESSOR_ONLY = PARAMETERS.has('processor');

// Adding ?live makes a page ignore the stored results, so that everything
// it shows comes from the model. The tests use it.
const LIVE = PARAMETERS.has('live');

// What the page is doing, for the scripts in tests/: filled in by startTool.
export const current = {};

// enabled: can be clicked; active: drawn in green; loading: shows a spinner
const setButton = function (id, { enabled = false, active = false, loading = false } = {}) {
  const button = $(id);
  if (!button) return;   // not every tool has a Load Model or an Upload Files button
  button.disabled = !enabled;
  button.classList.toggle('is-success', active);
  button.classList.toggle('is-light', active);
  button.classList.toggle('is-loading', loading);
};

const showMessage = function (text) {
  const message = document.createElement('p');
  message.className = 'notification is-danger is-light m-4';
  message.textContent = text;
  $('annotation-output').replaceChildren(message);
};

export async function startTool(tool) {
  buildPage(tool);

  const output = $('annotation-output');
  const timeLabel = $('time-label');
  const type = INPUT_TYPES[tool.input];

  let model = null;
  let loading = false;   // the model is being loaded
  let items = [];        // inputs of the latest run
  let source = null;     // the example they are, as a key of stored/, if any
  let stored = null;     // the stored results for them, if there are any
  let results = [];      // { item, result } for every input that succeeded
  let running = false;
  let waiting = null;    // { items, key }: a run that is waiting for the model

  // The four buttons. Examples and uploads can be chosen at any time; what
  // needs the model waits for it.
  const refresh = function () {
    const open = { enabled: !running, active: true, loading: running };
    setButton('annotation-example', open);
    setButton('annotation-upload', open);
    setButton('annotation-load', {
      enabled: Boolean(tool.model) && !model, active: !model, loading,
    });
    setButton('annotation-download', {
      enabled: !running && results.length > 0, active: running || results.length > 0, loading: running,
    });
  };
  refresh();

  const hint = $('annotation-hint');
  const askForModel = function () {
    hint.hidden = false;
    hint.textContent = loading
      ? 'This needs the model, and will run as soon as the model has loaded.'
      : 'This needs the model. Click \u201cLoad Model\u201d and it will run once the model has loaded.';
    hint.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  let impl;
  try {
    impl = (await import(`../tools/${tool.id}.js`)).default;
  } catch (error) {
    console.error(error);
    showMessage('This page could not be started. Please reload it to try again.');
    return;
  }

  // ---- running ----------------------------------------------------------

  const annotate = (item, extras) =>
    impl.annotate
      ? impl.annotate(item, model, extras)
      : model.run(item.text ?? item.url, tool.options);

  const context = {
    get model() { return model; },
    options: $('annotation-options'),
    output,
    run: (newItems) => runFrom(() => newItems),
    rerun: () => runFrom(() => items, source),
    askForModel,
  };

  // key: the example the items are, as a key of stored/ (null for any
  // other input); quiet: say nothing if they have to wait for the model
  const run = async function (newItems, key, quiet) {
    if (newItems.length === 0) {
      showMessage('There was nothing to process in that selection.');
      return;
    }

    // Use the stored results when there are some for what the tool's
    // controls say; for a new example, set the controls to suit them.
    const again = newItems === items;
    // (?live does not apply to a tool whose stored results are all it has)
    const live = LIVE && typeof tool.stored !== 'string';
    const kept = again ? stored : (live ? null : await loadStored(tool, key, newItems));
    if (kept && !again && !((impl.variant?.() ?? '') in kept.variants)) {
      impl.setVariant?.(Object.keys(kept.variants)[0]);
    }
    const ready = kept?.variants[impl.variant?.() ?? ''] ?? null;

    if (!ready && tool.model && !model && !impl.ready?.(newItems)) {
      if (waiting && waiting.items !== items && waiting.items !== newItems) {
        releaseItems(waiting.items);
      }
      waiting = { items: newItems, key };
      if (!quiet) askForModel();
      return;
    }

    if (!again) releaseItems(items);
    items = newItems;
    source = key;
    stored = kept;
    results = [];
    hint.hidden = true;
    running = true;
    refresh();
    output.replaceChildren();
    timeLabel.textContent = '';
    $('file-progress-run').value = 0;

    const started = performance.now();
    const seconds = () => (performance.now() - started) / 1000;
    await impl.begin?.(context);
    const slots = impl.place ? items.map((item) => impl.place(item, output)) : [];
    const failed = [];

    // done: how many inputs are finished, counting part of the current one
    const report = function (done) {
      $('file-progress-run').value = (100 * done) / items.length;
      if (done <= 0) return;
      const remaining = (seconds() / done) * (items.length - done);
      timeLabel.innerHTML =
        `Estimated time remaining: <strong>${remaining.toFixed(1)}</strong> seconds.`;
    };

    for (const [index, item] of items.entries()) {
      try {
        const result = ready
          ? await (impl.unpack?.(ready[index]) ?? ready[index])
          : await annotate(item, {
              slot: slots[index],
              progress: (fraction) => report(index + fraction),
            });
        if (impl.show) await impl.show(slots[index], result, item);
        results.push({ item, result });
      } catch (error) {
        console.error(error);
        failed.push(item.name);
        if (slots[index]) {
          slots[index].result.classList.add('has-text-danger');
          slots[index].result.textContent = `This input could not be processed (${error.message}).`;
        }
      }

      report(index + 1);
    }

    if (impl.finish) {
      if (results.length > 0) await impl.finish(output, results, context);
      if (failed.length > 0) {
        const note = document.createElement('p');
        note.className = 'notification is-danger is-light m-4';
        note.textContent = results.length > 0
          ? `${failed.length} of the ${items.length} inputs could not be processed: ${failed.join(', ')}`
          : 'None of the inputs could be processed.';
        output.prepend(note);
      }
    }

    timeLabel.innerHTML = ready
      ? 'Showing results that were saved earlier.'
      : `Finished in <strong>${seconds().toFixed(1)}</strong> seconds.`;
  };

  // Start a run from something that may fail or take time to prepare.
  // Returns once the run is over (or was not started).
  let busy = null;   // the run under way, if any
  const runFrom = function (prepare, key = null, quiet = false) {
    if (busy) return busy;
    closeDialogs();
    busy = (async () => {
      try {
        await run(await prepare(), key, quiet);
      } catch (error) {
        console.error(error);
        showMessage(error.message);
      } finally {
        running = false;
        busy = null;
        refresh();
      }
    })();
    return busy;
  };

  const runStarter = (quiet) => runFrom(() => starterItems(tool), 'starter', quiet);

  Object.assign(current, {
    tool, impl, context,
    items: () => items,
    results: () => results,
    busy: () => busy !== null || loading,
  });

  // ---- load model -------------------------------------------------------

  $('annotation-load')?.addEventListener('click', async () => {
    if (loading || model) return;
    loading = true;
    refresh();
    if (!hint.hidden) askForModel();
    try {
      const fresh = new Model((progress) => {
        if (progress.status === 'progress' && progress.file?.endsWith('onnx')) {
          $('file-progress-load').value = progress.progress;
        }
      });
      await fresh.load({
        task: tool.task, model: tool.model, segmenter: tool.segmenter,
        dtype: tool.dtype, gpu: PROCESSOR_ONLY ? false : tool.gpu, engine: tool.engine,
      });
      $('model-device').textContent = fresh.device === 'webgpu'
        ? ' loaded, using graphics card (WebGPU)'
        : ' loaded, using processor (WebAssembly)';
      model = fresh;
    } catch (error) {
      console.error(error);
      hint.hidden = false;
      hint.textContent = `The model could not be loaded (${error.message}).`;
      loading = false;
      refresh();
      return;
    }
    $('file-progress-load').value = 100;
    loading = false;
    hint.hidden = true;
    refresh();
    impl.loaded?.(context);

    // run what was waiting for the model; failing that, if the page shows
    // nothing yet, its starting example
    await busy;
    if (waiting) {
      const { items: held, key } = waiting;
      waiting = null;
      runFrom(() => held, key);
    } else if (results.length === 0 && tool.starter) {
      runStarter();
    }
  });

  // ---- examples ---------------------------------------------------------

  $('annotation-example').addEventListener('click', () => openDialog('modal-example'));

  examplesFor(tool).then((examples) => {
    for (const example of examples) {
      const article = document.createElement('article');
      article.className = 'media';
      article.innerHTML = `
        <figure class="media-left">
          <p class="image is-128x128"><img src="${example.thumbnail}" alt="" /></p>
        </figure>
        <div class="media-content">
          <div class="content">
            <p class="example-par">${example.title}<br />${example.description}</p>
            <div class="buttons">
              <button class="button is-small is-success btn-use-it" data-set="short">Use It</button>
              ${example.long
                ? '<button class="button is-small is-success btn-use-it" data-set="long">Use It (long)</button>'
                : ''}
              <a class="button is-small is-success is-light" href="${escapeHtml(example.link)}"
                target="_blank" rel="noopener noreferrer">Explore the Collection</a>
            </div>
          </div>
        </div>`;
      for (const button of article.querySelectorAll('.btn-use-it')) {
        button.dataset.key = `${example.key}-${button.dataset.set}`;
        button.addEventListener('click', () => {
          runFrom(
            () => itemsFromPaths(example[button.dataset.set], tool),
            `${example.key}-${button.dataset.set}`,
          );
        });
      }
      $('example-body').append(article);
    }
  }).catch((error) => {
    console.error(error);
    $('example-body').textContent = 'The examples could not be loaded.';
  });

  // ---- uploads ----------------------------------------------------------

  const fileInput = $('file-input');
  fileInput.accept = type.accept;
  fileInput.multiple = type.multiple;
  $('annotation-upload-span').textContent = type.uploadLabel;
  $('annotation-video-upload-span').textContent = 'Upload video file…';
  $('upload-instructions').textContent = type.instructions;
  $('url-container').hidden = !type.url;
  $('video-container').hidden = !type.video;
  $('file-video-input').accept = 'video/*';

  $('annotation-upload')?.addEventListener('click', () => openDialog('modal-upload'));

  // read the chosen files, then clear the input so the same files can be
  // chosen again later
  const takeFiles = function (input) {
    const files = [...input.files];
    input.value = '';
    return files;
  };

  fileInput.addEventListener('change', () => {
    const files = takeFiles(fileInput);
    runFrom(() => itemsFromFiles(files, tool));
  });

  $('file-video-input').addEventListener('change', () => {
    const [file] = takeFiles($('file-video-input'));
    const interval = parseFloat($('video-frame-interval').value);
    if (!file) return;
    runFrom(() => {
      if (!(interval > 0)) throw new Error('The interval between frames must be above zero.');
      running = true;
      refresh();
      return itemsFromVideo(file, interval);
    });
  });

  $('url-input').addEventListener('keydown', (event) => {
    const url = $('url-input').value.trim();
    if (event.key === 'Enter' && url !== '') runFrom(() => [itemFromUrl(url)]);
  });

  // ---- description and download -------------------------------------------

  impl.setup?.(context);

  // the page opens with its starting example
  if (tool.starter) runStarter(true);

  $('modal-info-open').addEventListener('click', () => openDialog('modal-info'));

  // the words on the page: see pages/README.md
  fetchText(`pages/${tool.id}/text.md`).then((text) => {
    $('annotation-description').innerHTML = toHtml(introduction(text));
    $('modal-info-content').innerHTML = toHtml(text);
  }).catch((error) => console.error(error));

  $('annotation-download').addEventListener('click', async () => {
    const file = impl.download
      ? await impl.download(results)
      : {
          name: 'data.csv',
          type: 'text/csv;charset=utf-8',
          content: toCsv(
            impl.columns,
            results.flatMap(({ item, result }) => impl.rows(item, result)),
          ),
        };
    saveFile(file);
  });
}
