// Speaker diarization: a model that labels every short frame of a recording
// with who is speaking, and a processor that joins the frames into segments.

import { AutoProcessor, AutoModelForAudioFrameClassification } from '../../extern/transformers.min.js';

export async function load({ model, dtype }, onProgress) {
  const settings = { dtype, device: 'wasm', progress_callback: onProgress };
  const [processor, classifier] = await Promise.all([
    AutoProcessor.from_pretrained(model, settings),
    AutoModelForAudioFrameClassification.from_pretrained(model, settings),
  ]);
  return { processor, classifier };
}

// input: the sound as samples at 16 kHz. Returns the segments in order,
// [{ id, start, end, confidence, label }], with times in seconds.
export async function run({ processor, classifier }, input) {
  const { logits } = await classifier(await processor(input));
  const [segments] = processor.post_process_speaker_diarization(logits, input.length);
  return segments.map((segment) => ({
    ...segment,
    label: classifier.config.id2label[segment.id],
  }));
}
