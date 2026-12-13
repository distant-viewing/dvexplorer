// Engine for YOLO object detectors exported from the ultralytics library to
// ONNX in their plain form: one input, `images`, of 640 x 640 pixels, and one
// output with a column for each of 8400 candidate boxes holding the centre,
// width and height of the box and then a score for every class.
//
// The model's folder needs onnx/model.onnx (with model_fp16.onnx and
// model_quantized.onnx beside it) and a config.json that names the classes:
// { "model_type": "yolos", "id2label": { "0": "head" } }.

import { AutoModel, Tensor } from '../../extern/transformers.min.js';

const SIZE = 640;
const GREY = 'rgb(114 114 114)';   // what the model saw around images in training

export async function load({ model, dtype, device }, onProgress) {
  const network = await AutoModel.from_pretrained(model, {
    dtype,
    device,
    progress_callback: onProgress,
  });
  return { network, labels: network.config.id2label };
}

// The image, shrunk or grown to fit in a grey square without changing its
// shape, as the numbers the model reads. `scale`, `left` and `top` say
// where the image sits in the square.
const letterbox = async function (url) {
  const image = await createImageBitmap(await (await fetch(url)).blob());
  const scale = Math.min(SIZE / image.width, SIZE / image.height);
  const width = Math.round(image.width * scale);
  const height = Math.round(image.height * scale);
  const left = Math.floor((SIZE - width) / 2);
  const top = Math.floor((SIZE - height) / 2);

  const context = new OffscreenCanvas(SIZE, SIZE).getContext('2d');
  context.fillStyle = GREY;
  context.fillRect(0, 0, SIZE, SIZE);
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, left, top, width, height);
  const { data } = context.getImageData(0, 0, SIZE, SIZE);

  // from red, green, blue, opacity for each pixel, 0 to 255, to all the
  // reds, then the greens, then the blues, 0 to 1
  const area = SIZE * SIZE;
  const values = new Float32Array(3 * area);
  for (let pixel = 0; pixel < area; pixel++) {
    for (let channel = 0; channel < 3; channel++) {
      values[channel * area + pixel] = data[4 * pixel + channel] / 255;
    }
  }
  return {
    tensor: new Tensor('float32', values, [1, 3, SIZE, SIZE]),
    left, top, width, height,
  };
};

// the share of the two boxes' combined area that both cover
const overlap = function (a, b) {
  const width = Math.min(a.xmax, b.xmax) - Math.max(a.xmin, b.xmin);
  const height = Math.min(a.ymax, b.ymax) - Math.max(a.ymin, b.ymin);
  if (width <= 0 || height <= 0) return 0;
  const shared = width * height;
  const area = (box) => (box.xmax - box.xmin) * (box.ymax - box.ymin);
  return shared / (area(a) + area(b) - shared);
};

// options.threshold: the lowest score a box may have
// options.overlap:   of two boxes of a class that overlap by more than
//                    this, only the one with the higher score is kept
//
// Returns [{ label, score, box: { xmin, ymin, xmax, ymax } }], best first,
// with box values as fractions of the image size.
export async function run(state, input, { threshold = 0.25, overlap: limit = 0.7 } = {}) {
  const { tensor, left, top, width, height } = await letterbox(input);
  const [output] = Object.values(await state.network({ images: tensor }));
  const [, rows, count] = output.dims;
  const at = (row, column) => output.data[row * count + column];

  const candidates = [];
  for (let column = 0; column < count; column++) {
    let best = 4;
    for (let row = 5; row < rows; row++) {
      if (at(row, column) > at(best, column)) best = row;
    }
    const score = at(best, column);
    if (score < threshold) continue;

    const [x, y, w, h] = [0, 1, 2, 3].map((row) => at(row, column));
    const clamp = (value) => Math.min(1, Math.max(0, value));
    candidates.push({
      label: state.labels[best - 4],
      score,
      box: {
        xmin: clamp((x - w / 2 - left) / width),
        ymin: clamp((y - h / 2 - top) / height),
        xmax: clamp((x + w / 2 - left) / width),
        ymax: clamp((y + h / 2 - top) / height),
      },
    });
  }
  candidates.sort((a, b) => b.score - a.score);

  const kept = [];
  for (const candidate of candidates) {
    const repeated = kept.some((other) =>
      other.label === candidate.label && overlap(other.box, candidate.box) > limit);
    if (!repeated) kept.push(candidate);
  }
  return kept;
}
