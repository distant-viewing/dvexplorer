# Distant Viewing Explorer

The Distant Viewing Explorer shows what computer vision, multimodal and
audio models do with visual and audiovisual collections. Every model runs in the
visitor's browser: nothing is uploaded, and there is no server beyond one
that hands out the files in this repository.

The site is plain HTML, CSS and JavaScript modules. There is nothing to
build or install: what is in the repository is what is served.

## Running it

```
python3 tests/serve.py
```

then open <http://127.0.0.1:8766/dvexplorer/>. (Any server of static files
will do, as long as it serves the top of the repository; this one also
records the test snapshots described below.) Changes to a file show up when
the page is reloaded.

## Where things are

| Path | What it holds |
| --- | --- |
| `js/tools.js` | The list of every page: its title, its place in the menu, its model and settings |
| `js/tools/<id>.js` | What is particular to one tool: how its result is shown and downloaded |
| `js/app/` | What the tools share: the page layout, loading a model, running inputs, uploads, downloads |
| `js/app/engines/` | How a model is loaded and run, for models that need more than the library's standard pipeline |
| `js/app/worker.js` | Runs the model away from the page, so the page stays responsive |
| `js/extern/` | The two libraries the site uses, kept as files (see its README) |
| `pages/<id>/` | The words on each page, as Markdown (see `pages/README.md`) |
| `notebooks/` | Python notebooks, one for a page, opened in Google Colab by the page's Python tag (`notebook` in `js/tools.js`) |
| `info/examples.json` | The example collections offered by the Load Example button |
| `stored/<id>/` | Results for the examples, worked out ahead of time so that a page can show them before its model is loaded |
| `img/`, `video/`, `data/` | The examples themselves, and the colour lists of the Color page |
| `css/site.css` | The site's own styles, on top of Bulma (`css/bulma.css`) |
| `tests/` | The page tests |

The comment at the top of `js/app/tool.js` describes what a file in
`js/tools/` provides, and the one at the top of `js/tools.js` every setting
a page can have.

## Changing a model

Edit the page's entry in `js/tools.js`. Models come from
[Hugging Face](https://huggingface.co) and must have ONNX files (most are
under `onnx-community` or `Xenova`).

A model comes in several forms, which trade size against accuracy. Two
settings choose between them:

- `gpu`: the form used on a graphics card (WebGPU). The default is `fp16`,
  half precision, which is half the download of `fp32`.
- `dtype`: the form used on the processor (WebAssembly), for browsers
  without a usable graphics card. The default is `q8`, the smallest.

**Check both before trusting a new model.** Many recent models give wrong
answers at half precision on a graphics card, with no error, and `q8` is
noticeably worse for some. Load the page normally, then again with
`?processor` added to its address (which keeps the model off the graphics
card), and compare the results with each other and with what the model
should give. If they disagree, set `gpu: 'fp32'`, or `dtype: 'fp16'`, as
several entries already do, and say why in a comment.

Then update the references in the page's `text.md`, its test baseline and
its stored results (both below).

## Adding a tool

1. Add an entry to `js/tools.js`, in the section of the menu it belongs to.
2. Add `js/tools/<id>.js`. For a model that takes an image and returns
   something to draw on it, `js/tools/classify.js` (a few lines) and
   `js/tools/object.js` are good starting points.
3. Add `pages/<id>/index.html`, a copy of any other page's, and
   `pages/<id>/text.md` with the description.
4. If the model is not one the library's `pipeline` function can run, add
   an engine in `js/app/engines/` and name it in the entry.

## Testing

`tests/snapshot.js` opens a page with `?live` (so that it shows what the
model gives, not the stored results), loads its model, runs its starting
example (or an example from the list), presses Download Output and writes a
summary of what came out to `tests/baseline/<id>.json`. `git diff tests/baseline` then shows
what a change did to the results. Times differ from run to run; anything
else that changes should be a change that was meant.

With the site served by `tests/serve.py`, from the browser console on any
page of it:

```
const { run } = await import('/dvexplorer/tests/all.js');
await run();                                  // every tool page
await run(['classify', 'object']);            // some of them
await run(undefined, { processor: true });    // without the graphics card
```

A run on the processor gives slightly different numbers, so look at its
results and then put the baselines back with `git checkout tests/baseline`.

Pitch + Voice measures sound with no model, in `js/app/phonetics.js`, which
follows Praat. `tests/phonetics.py` compares what it gives with Praat's own
numbers, as the `praat` annotator of `dvt` makes them, on the example videos;
run it after changing that file, with a Python that has `dvt[voice]`, and
ffmpeg and node (or, on a Mac, the `jsc` that comes with the system).

## Stored results

A page shows its examples, and lets their output be downloaded, before the
model is loaded. It does so from files in `stored/<id>/`, one for each
example, which hold what the model gave when they were made.
`js/app/stored.js` describes the files. Depth Estimation, Image
Segmentation, Find Anything and Image Caption offer only the short image
sets (`longSets: false` in `js/tools.js`): a large set adds little there,
and its results would be very large or take hours to make.

Shot Boundary is different: the page works nothing out and takes no
uploads. Its stored files hold the shots that the `dvt` Python module finds
in the example videos, and are written by `python3 tests/shots.py` (which
needs `pip install dvt`). Run it again if the example videos change.

**After changing a model, make them again**, or the examples will go on
showing the old model's results. With the site served by `tests/serve.py`,
from the browser console:

```
const { store } = await import('/dvexplorer/tests/store.js');
await store();                 // every page; takes a while
await store(['classify']);     // some of them
await store(undefined, { missing: true });   // only examples with no file yet
```

Adding `?live` to a page's address makes it ignore the stored results.

## Updating the libraries

See `js/extern/README.md`.

## Publishing

See `PUBLISH.md`.
