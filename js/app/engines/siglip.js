// Engine for SigLIP, which places images and text in the same space so that
// they can be compared. Results are embeddings: lists of numbers of length 1.
//
// The image half is always loaded; the text half only when the tool's task
// is 'image-text-embedding'.

import {
  AutoTokenizer, AutoProcessor, SiglipTextModel, SiglipVisionModel, RawImage,
} from '../../extern/transformers.min.js';

export async function load({ task, model, dtype }, onProgress) {
  const settings = { dtype, device: 'wasm', progress_callback: onProgress };
  const withText = task === 'image-text-embedding';

  const [processor, vision, tokenizer, text] = await Promise.all([
    AutoProcessor.from_pretrained(model, settings),
    SiglipVisionModel.from_pretrained(model, settings),
    withText ? AutoTokenizer.from_pretrained(model, settings) : null,
    withText ? SiglipTextModel.from_pretrained(model, settings) : null,
  ]);
  return { processor, vision, tokenizer, text };
}

// input is the address of an image, or a piece of text when
// options.kind is 'text'
export async function run(state, input, options = {}) {
  let output;
  if (options.kind === 'text') {
    const tokens = state.tokenizer([input], { padding: 'max_length', truncation: true });
    output = await state.text(tokens);
  } else {
    const image = await RawImage.fromURL(input);
    output = await state.vision(await state.processor(image));
  }
  return output.pooler_output.normalize(2, 1).data;
}
