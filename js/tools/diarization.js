import { player, audioSamples } from '../app/media.js';

const SILENCE = 'NO_SPEAKER';

export default {
  place(item, output) {
    player(item, output);
    const result = document.createElement('ul');
    result.className = 'pt-4';
    output.append(result);
    return { result };
  },

  annotate: async (item, model) => model.run(await audioSamples(item.url)),

  // one line for each stretch of speech; click it to hear it
  show(slot, segments) {
    for (const { label, start, end, confidence } of segments) {
      if (label === SILENCE) continue;
      const line = document.createElement('li');
      line.innerHTML = `
        <span class="seek" data-timestamp="${start.toFixed(2)}"><strong>${label}:</strong>
        ${start.toFixed(2)} &rarr; ${end.toFixed(2)} (${(100 * confidence).toFixed(2)})</span>`;
      slot.result.append(line);
    }
    if (slot.result.children.length === 0) slot.result.textContent = 'No speech was found.';
  },

  columns: ['path', 'id', 'start', 'stop', 'confidence', 'label'],
  rows: (item, segments) =>
    segments.map(({ id, start, end, confidence, label }) =>
      [item.name, id, start, end, confidence, label]),
};
