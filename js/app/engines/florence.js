// Engine for Florence-2, a model that writes about an image. What it writes
// depends on the task it is given, a word in angle brackets: <CAPTION> for
// one sentence, <DETAILED_CAPTION> and <MORE_DETAILED_CAPTION> for longer
// descriptions and <OCR> for the text that appears in the image.

import {
  AutoProcessor, AutoTokenizer, Florence2ForConditionalGeneration, RawImage,
} from '../../extern/transformers.min.js';

// dtype may name a form for each of the model's four files (see js/tools.js)
export async function load({ model, dtype, device }, onProgress) {
  const settings = { dtype, device, progress_callback: onProgress };
  return {
    processor: await AutoProcessor.from_pretrained(model, settings),
    tokenizer: await AutoTokenizer.from_pretrained(model, settings),
    writer: await Florence2ForConditionalGeneration.from_pretrained(model, settings),
  };
}

// input is the address of an image; returns the text the model wrote
export async function run(state, input, { task = '<CAPTION>', max_new_tokens = 128 } = {}) {
  const image = await RawImage.fromURL(input);
  const inputs = await state.processor(image, state.processor.construct_prompts(task));
  const written = await state.writer.generate({ ...inputs, max_new_tokens });
  const [text] = state.tokenizer.batch_decode(written, { skip_special_tokens: false });
  return state.processor.post_process_generation(text, task, image.size)[task].trim();
}
