# Libraries kept with the site

Copied from their published packages, unchanged, so the site needs no build
step. To update one, replace the file with the same file from a newer
release and note the version here.

| File | Library | Version | Taken from |
| --- | --- | --- | --- |
| `transformers.min.js` | Transformers.js (`@huggingface/transformers`) | 4.3.2 | `dist/transformers.min.js` in the npm package |
| `zip.min.js` | zip.js | (as first added) | |

Transformers.js fetches its WebAssembly runtime (onnxruntime-web) from
cdn.jsdelivr.net and the models from huggingface.co when a page loads a
model.

## When updating Transformers.js

Run the Transcription page on the Angela Davis example and compare with
`tests/baseline/transcription.json`. `js/tools/transcription.js` corrects
the word times that version 4.3.2 reports (each word's time is really the
end of the word) and cuts long recordings itself, because that version
repeats words where its own overlapping pieces meet. If a later version
reports word times correctly, the correction there must be removed.
