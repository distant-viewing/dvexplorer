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
//   annotate(item, model, { slot, progress })   compute the result (default:
//                         run the model on the item's text or url with the
//                         tool's `options`). `slot` is what place() returned
//                         and progress(fraction) reports how far along a
//                         long computation is, from 0 to 1
//   download(results)     build the download instead of a CSV; returns
//                         { name, type, content }
//
// `context` is { model, options, output, run, rerun }: the loaded model
// (null when the tool has none), the empty area under the buttons for the
// tool's own controls, the output area, a function that starts a run on a
// list of items, and one that runs the current inputs again.

import { buildPage, openDialog, closeDialogs } from './layout.js';
import { fetchText, escapeHtml } from './site.js';
import { toHtml, introduction } from './markdown.js';
import { Model } from './model.js';
import { toCsv, saveFile } from './download.js';
import {
  INPUT_TYPES, starterItems, examplesFor, itemsFromPaths, itemsFromFiles,
  itemFromUrl, itemsFromVideo, releaseItems,
} from './inputs.js';

const $ = (id) => document.getElementById(id);

// Adding ?processor to a page's address keeps its model off the graphics
// card: for computers on which the graphics card gives trouble, and for
// testing what visitors without one will see.
const PROCESSOR_ONLY = new URLSearchParams(location.search).has('processor');

// enabled: can be clicked; active: drawn in green; loading: shows a spinner
const setButton = function (id, { enabled = false, active = false, loading = false } = {}) {
  const button = $(id);
  button.disabled = !enabled;
  button.classList.toggle('is-success', active);
  button.classList.toggle('is-light', active);
  button.classList.toggle('is-loading', loading);
};

// The four buttons for each stage of the page's life.
const setStage = function (stage) {
  const on = { enabled: true, active: true };
  const busy = { active: true, loading: true };
  const settings = {
    //         load model            example / upload   download
    start:   [on,                    {},                {}],
    loading: [{ ...on, loading: true }, {},             {}],
    ready:   [{},                    on,                {}],
    running: [{},                    busy,              busy],
    done:    [{},                    on,                on],
  }[stage];

  setButton('annotation-load', settings[0]);
  setButton('annotation-example', settings[1]);
  setButton('annotation-upload', settings[1]);
  setButton('annotation-download', settings[2]);
};

const showMessage = function (text) {
  const message = document.createElement('p');
  message.className = 'notification is-danger is-light m-4';
  message.textContent = text;
  $('annotation-output').replaceChildren(message);
};

export async function startTool(tool) {
  buildPage(tool);
  setStage('start');

  const output = $('annotation-output');
  const timeLabel = $('time-label');
  const type = INPUT_TYPES[tool.input];

  let model = null;
  let items = [];     // inputs of the latest run
  let results = [];   // { item, result } for every input that succeeded
  let running = false;

  let impl;
  try {
    impl = (await import(`../tools/${tool.id}.js`)).default;
  } catch (error) {
    console.error(error);
    showMessage('This page could not be started. Please reload it to try again.');
    $('annotation-load').disabled = true;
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
    rerun: () => runFrom(() => items),
  };

  const run = async function (newItems) {
    if (newItems.length === 0) {
      showMessage('There was nothing to process in that selection.');
      return;
    }

    if (newItems !== items) releaseItems(items);
    items = newItems;
    results = [];
    setStage('running');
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
        const result = await annotate(item, {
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

    timeLabel.innerHTML = `Finished in <strong>${seconds().toFixed(1)}</strong> seconds.`;
    setStage(results.length > 0 ? 'done' : 'ready');
  };

  // start a run from something that may fail or take time to prepare
  const runFrom = async function (prepare) {
    if (running) return;
    running = true;
    closeDialogs();
    try {
      await run(await prepare());
    } catch (error) {
      console.error(error);
      showMessage(error.message);
      setStage('ready');
    } finally {
      running = false;
    }
  };

  // ---- load model -------------------------------------------------------

  $('annotation-load').addEventListener('click', async () => {
    if ($('annotation-load').classList.contains('is-loading')) return;
    setStage('loading');
    try {
      if (tool.model) {
        model = new Model((progress) => {
          if (progress.status === 'progress' && progress.file?.endsWith('onnx')) {
            $('file-progress-load').value = progress.progress;
          }
        });
        await model.load({
          task: tool.task, model: tool.model, segmenter: tool.segmenter,
          dtype: tool.dtype, gpu: PROCESSOR_ONLY ? false : tool.gpu, engine: tool.engine,
        });
        $('model-device').textContent = model.device === 'webgpu'
          ? ' loaded, using graphics card (WebGPU)'
          : ' loaded, using processor (WebAssembly)';
      }
    } catch (error) {
      console.error(error);
      showMessage(`The model could not be loaded (${error.message}).`);
      setStage('start');
      return;
    }
    $('file-progress-load').value = 100;
    setStage('ready');
    if (tool.starter) runFrom(() => starterItems(tool));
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
        button.addEventListener('click', () => {
          runFrom(() => itemsFromPaths(example[button.dataset.set], tool));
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

  $('annotation-upload').addEventListener('click', () => openDialog('modal-upload'));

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
      setStage('running');
      return itemsFromVideo(file, interval);
    });
  });

  $('url-input').addEventListener('keydown', (event) => {
    const url = $('url-input').value.trim();
    if (event.key === 'Enter' && url !== '') runFrom(() => [itemFromUrl(url)]);
  });

  // ---- description and download -------------------------------------------

  impl.setup?.(context);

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
