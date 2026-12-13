// Engine that finds whatever a phrase describes in an image, using two
// models one after the other: Grounding DINO draws a box around each thing
// that matches the phrase, and Segment Anything turns a box, or a point
// someone clicked, into the exact outline of the thing there.
//
// `model` names the Grounding DINO model and `segmenter` the Segment
// Anything one.

import {
  AutoProcessor, AutoModelForZeroShotObjectDetection, Sam2Model, RawImage,
} from '../../extern/transformers.min.js';

const LONGEST = 1024;   // larger images are shrunk to this many pixels a side

export async function load({ model, segmenter, dtype, device }, onProgress) {
  const settings = { dtype, device, progress_callback: onProgress };
  return {
    finderProcessor: await AutoProcessor.from_pretrained(model, settings),
    finder: await AutoModelForZeroShotObjectDetection.from_pretrained(model, settings),
    outlinerProcessor: await AutoProcessor.from_pretrained(segmenter, settings),
    outliner: await Sam2Model.from_pretrained(segmenter, settings),
    seen: null,   // the last image, and what the outliner worked out about it
  };
}

// The image at `url`, read once and kept until another image is asked for,
// as most of the outliner's work depends on the image alone.
const look = async function (state, url) {
  if (state.seen?.url !== url) {
    let image = await RawImage.fromURL(url);
    const scale = LONGEST / Math.max(image.width, image.height);
    if (scale < 1) {
      image = await image.resize(Math.round(image.width * scale), Math.round(image.height * scale));
    }
    state.seen = { url, image, embeddings: null };
  }
  return state.seen;
};

// The outline of what is in a box ([xmin, ymin, xmax, ymax], in pixels) or
// at a point ([x, y]): { score, mask }, where mask is { data, width, height }
// with 1 for the pixels inside and 0 outside, and score is the model's own
// estimate of how well the mask fits.
const outline = async function (state, seen, { box, point }) {
  const prompt = box
    ? { input_boxes: [[box]] }
    : { input_points: [[[point]]], input_labels: [[[1]]] };
  const inputs = await state.outlinerProcessor(seen.image, prompt);

  seen.embeddings ??= await state.outliner.get_image_embeddings(inputs);
  const output = await state.outliner({ ...inputs, ...seen.embeddings });

  // the model offers three masks; keep the one it scores highest
  const [masks] = await state.outlinerProcessor.post_process_masks(
    output.pred_masks, inputs.original_sizes, inputs.reshaped_input_sizes,
  );
  const [height, width] = masks.dims.slice(-2);
  const scores = [...output.iou_scores.data];
  const best = scores.indexOf(Math.max(...scores));
  const from = best * width * height;
  return {
    score: scores[best],
    mask: { data: Uint8Array.from(masks.data.subarray(from, from + width * height)), width, height },
  };
};

// The phrase as the model wants it: in lower case and without "a" or "the"
// in front, which the model would otherwise find in everything.
const wording = (phrase) =>
  phrase.toLowerCase().replace(/[.\s]+$/, '').replace(/^\s*(an?|the)\s+/, '');

// input is the address of an image, and options either
//
//   { phrases, threshold }   find what each phrase describes. Returns
//         [{ label, score, box: { xmin, ymin, xmax, ymax }, mask }] with
//         the phrase as the label and box values as fractions of the image
//   { point: [x, y] }        outline whatever is at the point, given as
//         fractions of the image. Returns { score, mask }
export async function run(state, input, { phrases = [], threshold = 0.3, point } = {}) {
  const seen = await look(state, input);
  const { width, height } = seen.image;

  if (point) {
    return outline(state, seen, { point: [point[0] * width, point[1] * height] });
  }

  const found = [];
  for (const phrase of phrases) {
    const inputs = await state.finderProcessor(seen.image, `${wording(phrase)}.`);
    const { logits, pred_boxes: boxes } = await state.finder(inputs);

    // For every candidate box the model scores each piece of the text.
    // The pieces are: a start mark, the words, the full stop, an end mark.
    const [, candidates, pieces] = logits.dims;
    const words = inputs.input_ids.dims[1] - 3;
    for (let candidate = 0; candidate < candidates; candidate++) {
      const at = (piece) => 1 / (1 + Math.exp(-logits.data[candidate * pieces + piece]));
      // The box's score is that of its best-matching word. (Words such as
      // "on" or "with" score close to nothing whatever the box holds.)
      const score = Math.max(...Array.from({ length: words }, (_, word) => at(word + 1)));
      if (score < threshold) continue;

      // from centre, width and height as fractions to corners in pixels
      const [x, y, w, h] = boxes.data.slice(4 * candidate, 4 * candidate + 4);
      found.push({
        label: phrase,
        score,
        box: [(x - w / 2) * width, (y - h / 2) * height, (x + w / 2) * width, (y + h / 2) * height],
      });
    }
  }
  found.sort((a, b) => b.score - a.score);

  const results = [];
  for (const { label, score, box } of found) {
    const [xmin, ymin, xmax, ymax] = box;
    results.push({
      label,
      score,
      box: { xmin: xmin / width, ymin: ymin / height, xmax: xmax / width, ymax: ymax / height },
      mask: (await outline(state, seen, { box })).mask,
    });
  }
  return results;
}
