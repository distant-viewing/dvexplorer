import { player, audioSamples, timeline } from '../app/media.js';
import { colour } from '../app/views.js';

const SILENCE = 'NO_SPEAKER';

export default {
  place(item, output) {
    const video = player(item, output);
    const strip = document.createElement('div');
    const result = document.createElement('ul');
    result.className = 'pt-4';
    output.append(strip, result);
    return { video, strip, result };
  },

  annotate: async (item, model) => model.run(await audioSamples(item.url)),

  // A strip under the player with a row for each speaker, and a line of
  // text for each stretch of speech. Click either to hear the stretch.
  show(slot, segments) {
    const spoken = segments.filter(({ label }) => label !== SILENCE);
    if (spoken.length === 0) {
      slot.result.textContent = 'No speech was found.';
      return;
    }

    const speakers = [...new Set(spoken.map(({ label }) => label))].sort();
    const span = ({ start, end }) => `${start.toFixed(2)} \u2192 ${end.toFixed(2)}`;
    slot.strip.replaceWith(timeline(slot.video, Math.max(...segments.map(({ end }) => end)),
      speakers.map((speaker, index) => ({
        name: speaker,
        parts: spoken.filter(({ label }) => label === speaker).map((segment) => ({
          start: segment.start,
          end: segment.end,
          title: `${speaker}: ${span(segment)}`,
          rgb: colour(index),
        })),
      }))));

    for (const segment of spoken) {
      const line = document.createElement('li');
      line.innerHTML = `
        <span class="seek" data-timestamp="${segment.start.toFixed(2)}">
        <strong style="color: rgb(${colour(speakers.indexOf(segment.label)).join(' ')})"
          >${segment.label}:</strong>
        ${span(segment)} (${(100 * segment.confidence).toFixed(2)})</span>`;
      slot.result.append(line);
    }
  },

  columns: ['path', 'id', 'start', 'stop', 'confidence', 'label'],
  rows: (item, segments) =>
    segments.map(({ id, start, end, confidence, label }) =>
      [item.name, id, start, end, confidence, label]),
};
