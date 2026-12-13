// Engine for SigLIP, which places images and text in the same space so that
// they can be compared. Results are embeddings: lists of numbers of length 1.
//
// The image half is always loaded; the text half only when the tool's task
// is 'image-text-embedding'.

import {
  AutoTokenizer, AutoProcessor, SiglipTextModel, SiglipVisionModel, RawImage,
} from '../../extern/transformers.min.js';

// dtype is the form of the model to load, or { vision, text } when the two
// halves need different forms.
export async function load({ task, model, dtype, device }, onProgress) {
  const settings = (half) => ({
    dtype: dtype[half] ?? dtype, device, progress_callback: onProgress,
  });
  const withText = task === 'image-text-embedding';

  const [processor, vision, tokenizer, text] = await Promise.all([
    AutoProcessor.from_pretrained(model, settings('vision')),
    SiglipVisionModel.from_pretrained(model, settings('vision')),
    withText ? AutoTokenizer.from_pretrained(model, settings('text')) : null,
    withText ? SiglipTextModel.from_pretrained(model, settings('text')) : null,
  ]);
  return { processor, vision, tokenizer, text };
}

// input is the address of an image, or a piece of text when
// options.kind is 'text'
export async function run(state, input, options = {}) {
  let output;
  if (options.kind === 'text') {
    // the model was trained on lower-case text, 64 pieces at a time
    const tokens = state.tokenizer([input.toLowerCase()], {
      padding: 'max_length', max_length: 64, truncation: true,
    });
    output = await state.text(tokens);
  } else {
    const image = await RawImage.fromURL(input);
    output = await state.vision(await state.processor(image));
  }
  return output.pooler_output.normalize(2, 1).data;
}
