// The default engine: a transformers.js pipeline for the tool's task.

import { pipeline } from '../../extern/transformers.min.js';

// Some tasks return images or tensors wrapped in library objects. Reduce
// those to plain { data, width, height, channels } before sending them.
const plainImage = ({ data, width, height, channels }) => ({ data, width, height, channels });

const SIMPLIFY = {
  'depth-estimation': (output) => plainImage(output.depth),
  'image-segmentation': (output) =>
    output.map(({ label, score, mask }) => ({ label, score, mask: plainImage(mask) })),
};

export async function load({ task, model, dtype, device }, onProgress) {
  const run = await pipeline(task, model, {
    dtype,
    device,
    progress_callback: onProgress,
  });
  return { run, simplify: SIMPLIFY[task] ?? ((output) => output) };
}

export async function run(state, input, options) {
  return state.simplify(await state.run(input, options));
}
