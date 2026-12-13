import { player, audioSamples } from '../app/media.js';

let language = null;   // the <select> under the buttons

export default {
  setup({ options }) {
    options.innerHTML = `
      <div class="language-select">
        <div class="select-label">Select language:</div>
        <select class="select" name="lang" id="select-lang"></select>
      </div>`;
    language = options.querySelector('select');
    for (const [code, name] of Object.entries(LANGUAGES)) {
      language.add(new Option(name, code));
    }
  },

  place(item, output) {
    player(item, output);
    const result = document.createElement('p');
    result.className = 'pt-4';
    output.append(result);
    return { result };
  },

  // the result is { text, chunks: [{ text, timestamp: [start, end] }] },
  // with one chunk for every word
  annotate: async (item, model) =>
    model.run(await audioSamples(item.url), {
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
      language: language.value,
      task: 'transcribe',
    }),

  // the words; click one to hear the recording from there
  show(slot, { chunks }) {
    for (const { text, timestamp: [start, end] } of chunks) {
      const word = document.createElement('span');
      word.className = 'seek';
      word.title = `${start} \u2192 ${end}`;
      word.dataset.timestamp = start;
      word.textContent = text;
      slot.result.append(word);
    }
    if (chunks.length === 0) slot.result.textContent = 'No speech was found.';
  },

  columns: ['path', 'text', 'start', 'end'],
  rows: (item, { chunks }) =>
    chunks.map(({ text, timestamp: [start, end] }) => [item.name, text.trim(), start, end]),
};

// The languages the model knows, by their codes. English comes first as
// the one chosen to begin with.
const LANGUAGES = {
  en: 'English',
  af: 'Afrikaans',
  sq: 'Albanian',
  am: 'Amharic',
  ar: 'Arabic',
  hy: 'Armenian',
  as: 'Assamese',
  az: 'Azerbaijani',
  ba: 'Bashkir',
  eu: 'Basque',
  be: 'Belarusian',
  bn: 'Bengali',
  bs: 'Bosnian',
  br: 'Breton',
  bg: 'Bulgarian',
  ca: 'Catalan / Valencian',
  zh: 'Chinese',
  hr: 'Croatian',
  cs: 'Czech',
  da: 'Danish',
  nl: 'Dutch / Flemish',
  et: 'Estonian',
  fo: 'Faroese',
  fi: 'Finnish',
  fr: 'French',
  gl: 'Galician',
  ka: 'Georgian',
  de: 'German',
  el: 'Greek',
  gu: 'Gujarati',
  ht: 'Haitian Creole / Haitian',
  ha: 'Hausa',
  haw: 'Hawaiian',
  he: 'Hebrew',
  hi: 'Hindi',
  hu: 'Hungarian',
  is: 'Icelandic',
  id: 'Indonesian',
  it: 'Italian',
  ja: 'Japanese',
  jw: 'Javanese',
  kn: 'Kannada',
  kk: 'Kazakh',
  km: 'Khmer',
  ko: 'Korean',
  lo: 'Lao',
  la: 'Latin',
  lv: 'Latvian',
  ln: 'Lingala',
  lt: 'Lithuanian',
  lb: 'Luxembourgish / Letzeburgesch',
  mk: 'Macedonian',
  mg: 'Malagasy',
  ms: 'Malay',
  ml: 'Malayalam',
  mt: 'Maltese',
  mi: 'Maori',
  mr: 'Marathi',
  mn: 'Mongolian',
  my: 'Myanmar / Burmese',
  ne: 'Nepali',
  no: 'Norwegian',
  nn: 'Nynorsk',
  oc: 'Occitan',
  ps: 'Pashto / Pushto',
  fa: 'Persian',
  pl: 'Polish',
  pt: 'Portuguese',
  pa: 'Punjabi / Panjabi',
  ro: 'Romanian / Moldavian / Moldovan',
  ru: 'Russian',
  sa: 'Sanskrit',
  sr: 'Serbian',
  sn: 'Shona',
  sd: 'Sindhi',
  si: 'Sinhala / Sinhalese',
  sk: 'Slovak',
  sl: 'Slovenian',
  so: 'Somali',
  es: 'Spanish / Castilian',
  su: 'Sundanese',
  sw: 'Swahili',
  sv: 'Swedish',
  tl: 'Tagalog',
  tg: 'Tajik',
  ta: 'Tamil',
  tt: 'Tatar',
  te: 'Telugu',
  th: 'Thai',
  bo: 'Tibetan',
  tr: 'Turkish',
  tk: 'Turkmen',
  uk: 'Ukrainian',
  ur: 'Urdu',
  uz: 'Uzbek',
  vi: 'Vietnamese',
  cy: 'Welsh',
  yi: 'Yiddish',
  yo: 'Yoruba',
};
