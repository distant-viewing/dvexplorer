// Engine for object detectors of the DETR family whose scores are read one
// class at a time (D-FINE, RT-DETR, RF-DETR). The library's own
// object-detection pipeline reads the scores of every model as DETR's,
// which for these models leaves nothing or adds things that are not there.
//
// The model proposes a fixed number of boxes and gives each a score for
// every class; no two boxes are meant for the same thing, so nothing has
// to be removed afterwards.

import { AutoModel, AutoProcessor, RawImage } from '../../extern/transformers.min.js';

export async function load({ model, dtype, device }, onProgress) {
  const settings = { dtype, device, progress_callback: onProgress };
  const processor = await AutoProcessor.from_pretrained(model, settings);
  const network = await AutoModel.from_pretrained(model, settings);
  return { processor, network, labels: network.config.id2label };
}

// options.threshold: the lowest score a box may have
//
// Returns [{ label, score, box: { xmin, ymin, xmax, ymax } }], best first,
// with box values as fractions of the image size.
export async function run(state, input, { threshold = 0.5 } = {}) {
  const image = await RawImage.fromURL(input);
  const { logits, pred_boxes: boxes } = await state.network(await state.processor(image));
  const [, candidates, classes] = logits.dims;

  const found = [];
  for (let candidate = 0; candidate < candidates; candidate++) {
    const scores = logits.data.subarray(candidate * classes, (candidate + 1) * classes);
    let best = 0;
    for (let index = 1; index < classes; index++) {
      if (scores[index] > scores[best]) best = index;
    }
    const score = 1 / (1 + Math.exp(-scores[best]));
    if (score < threshold) continue;

    // the box comes as its centre, width and height
    const [x, y, width, height] = boxes.data.subarray(4 * candidate, 4 * candidate + 4);
    const clamp = (value) => Math.min(1, Math.max(0, value));
    found.push({
      label: state.labels[best] ?? String(best),
      score,
      box: {
        xmin: clamp(x - width / 2), ymin: clamp(y - height / 2),
        xmax: clamp(x + width / 2), ymax: clamp(y + height / 2),
      },
    });
  }
  return found.sort((a, b) => b.score - a.score);
}
