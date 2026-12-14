import { player, audioSamples, splitAtPauses, SAMPLE_RATE } from '../app/media.js';

let language = null;   // the <select> under the buttons

const round = (seconds) => Math.round(seconds * 100) / 100;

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
    const video = player(item, output);
    const result = document.createElement('p');
    result.className = 'pt-4';
    output.append(result);
    return { video, result };
  },

  // The result is { chunks: [{ text, timestamp: [start, end] }] }, with one
  // chunk for every word and times in seconds.
  //
  // The model hears at most 30 seconds at once, so a longer recording is
  // cut at pauses and transcribed piece by piece. (The library can do the
  // cutting itself, with overlapping pieces, but version 4.3.2 then repeats
  // words where two pieces meet.)
  async annotate(item, model, { progress }) {
    const options = { return_timestamps: 'word', language: language.value, task: 'transcribe' };
    const pieces = splitAtPauses(await audioSamples(item.url));
    const chunks = [];

    for (const [index, piece] of pieces.entries()) {
      const { chunks: words } = await model.run(piece.samples, options);

      // Version 4.3.2 of the library reports, as the start of a word, the
      // moment its first part has been said: for most words, the moment the
      // word ends. So each word runs from the time reported for the word
      // before it (or the start of the piece) to the time reported for it.
      // With an older or corrected library, use the times as they come.
      let from = piece.start;
      for (const { text, timestamp: [reported] } of words) {
        const length = piece.samples.length / SAMPLE_RATE;
        const to = piece.start + Math.min(reported ?? length, length);
        chunks.push({ text, timestamp: [round(from), round(Math.max(from, to))] });
        from = Math.max(from, to);
      }
      progress((index + 1) / pieces.length);
    }
    return { chunks };
  },

  // the words; click one to hear the recording from there. While the
  // recording plays, the word being said is marked.
  show(slot, { chunks }) {
    slot.video.addEventListener('timeupdate', () => {
      const now = slot.video.currentTime;
      [...slot.result.children].forEach((word, index) => {
        const [start, end] = chunks[index].timestamp;
        word.classList.toggle('is-spoken', start <= now && now < end);
      });
    });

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

  // the examples are stored in the language that is spoken in them
  variant: () => language.value,
  setVariant(code) {
    language.value = code;
  },
  variants: (key) => [key.startsWith('macron') ? 'fr' : 'en'],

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
