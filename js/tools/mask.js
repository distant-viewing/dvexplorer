import { textTool } from '../app/text.js';

const MASK = '[MASK]';

export default textTool({
  heading: 'Predicted Masks',

  // the result is [{ score, token, token_str, sequence }], the likeliest
  // words for the gap, or null when the text has no gap to fill
  annotate: async (item, model) => (item.text.includes(MASK) ? model.run(item.text) : null),

  parts: (words) =>
    words === null
      ? `No ${MASK} found in input.`
      : words.map(({ token_str, score }) => [token_str.trim(), score]),

  columns: ['path', 'input', 'score', 'token_id', 'token', 'phrase'],
  rows: (item, words) =>
    (words ?? []).map(({ score, token, token_str, sequence }) =>
      [item.name, item.text, score, token, token_str.trim(), sequence]),
});
