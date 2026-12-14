import { player, audioSamples, SAMPLE_RATE } from '../app/media.js';

// The measures that can be drawn: the columns of the result they come from
// (more than one for the formants), how to show their values, and the
// colour of each line. They are the columns of the `praat` annotator of the
// Distant Viewing Toolkit.
const BLUE = '#4384f3';
const MEASURES = {
  pitch: {
    short: 'Pitch',
    name: 'Pitch', unit: 'Hz', digits: 0, dots: true,
    series: [{ key: 'f0_hz', label: 'Pitch', colour: BLUE }],
  },
  loudness: {
    short: 'Loudness',
    name: 'Loudness', unit: 'dB', digits: 1,
    series: [{ key: 'intensity_db', label: 'Loudness', colour: BLUE }],
  },
  harmonicity: {
    short: 'Harmonicity',
    name: 'Harmonicity (clear versus breathy or rough voice)', unit: 'dB', digits: 1, dots: true,
    series: [{ key: 'hnr_db', label: 'Harmonicity', colour: BLUE }],
  },
  formants: {
    short: 'Formants',
    name: 'Formants (the resonances that shape vowels)', unit: 'Hz', digits: 0, dots: true, voiced: true,
    series: [
      { key: 'f1_hz', label: 'F1', colour: BLUE },
      { key: 'f2_hz', label: 'F2', colour: '#ea9b15' },
      { key: 'f3_hz', label: 'F3', colour: '#1cb481' },
    ],
  },
  cog: {
    short: 'Centre of gravity',
    name: 'Centre of gravity of the spectrum (bright versus dark sound)', unit: 'Hz', digits: 0,
    series: [{ key: 'cog_hz', label: 'Centre of gravity', colour: BLUE }],
  },
  tilt: {
    short: 'Spectral tilt',
    name: 'Spectral tilt (how fast the sound weakens with frequency)', unit: 'dB/kHz', digits: 2,
    series: [{ key: 'spectral_tilt_db_per_khz', label: 'Tilt', colour: BLUE }],
  },
  jitter: {
    short: 'Jitter',
    name: 'Jitter (how much the length of each vibration varies)', unit: '%', digits: 2, scale: 100,
    series: [{ key: 'jitter_local', label: 'Jitter', colour: BLUE }],
  },
  shimmer: {
    short: 'Shimmer',
    name: 'Shimmer (how much the strength of each vibration varies)', unit: '%', digits: 2, scale: 100,
    series: [{ key: 'shimmer_local', label: 'Shimmer', colour: BLUE }],
  },
};

const COLUMNS = [
  'time', 'f0_hz', 'intensity_db', 'hnr_db', 'f1_hz', 'f2_hz', 'f3_hz', 'f4_hz',
  'b1_hz', 'b2_hz', 'b3_hz', 'b4_hz', 'cog_hz', 'spectral_sd_hz', 'spectral_skewness',
  'spectral_kurtosis', 'spectral_tilt_db_per_khz', 'jitter_local', 'shimmer_local',
];

const STEP = 0.01;          // seconds between frames
const CLOSE_UP = 6;         // seconds shown in the close-up
const TEXT = 'hsl(0deg 0% 29%)';
const GRID = 'hsl(0deg 0% 90%)';
const FONT = '11px "Noto Sans", sans-serif';

let picker = null;   // the <select> under the buttons
let current = null;  // what is shown: { slot, result }

// ---- small helpers ----------------------------------------------------------

const quantile = function (values, q) {
  const sorted = values.filter((v) => !Number.isNaN(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return NaN;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))];
};

const format = (value, digits) => (Number.isNaN(value) ? '–' : value.toFixed(digits));

const clock = function (seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${(seconds - 60 * minutes).toFixed(1).padStart(4, '0')}`;
};

// The values of a series, scaled for showing, NaN where the frame is not
// voiced if the measure only makes sense for voice.
const valuesOf = function (result, measure, key) {
  const scale = measure.scale ?? 1;
  return Array.from(result[key], (value, k) =>
    (measure.voiced && Number.isNaN(result.f0_hz[k]) ? NaN : value * scale));
};

// a round step for about `count` gridlines between lo and hi
const niceStep = function (lo, hi, count) {
  const raw = (hi - lo) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw);
};

// A canvas that keeps its drawing sharp at any size, inside a box that
// holds a line for the playhead and a tooltip.
const chartBox = function (height, label) {
  const box = document.createElement('div');
  box.className = 'phonetics-chart';
  box.style.height = `${height}px`;
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', label);
  const canvas = document.createElement('canvas');
  const tip = document.createElement('div');
  tip.className = 'phonetics-tip';
  tip.hidden = true;
  const rule = document.createElement('div');
  rule.className = 'phonetics-rule';
  rule.hidden = true;
  box.append(canvas, rule, tip);
  return { box, canvas, tip, rule, height };
};

const prepare = function (chart) {
  const width = chart.box.clientWidth;
  const ratio = window.devicePixelRatio || 1;
  chart.canvas.width = Math.round(width * ratio);
  chart.canvas.height = Math.round(chart.height * ratio);
  const context = chart.canvas.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, chart.height);
  return { context, width };
};

const MARGIN = { left: 52, right: 12, top: 10, bottom: 22 };

// Draws the measure's series between times `from` and `to` (seconds) on
// the chart, with gridlines, and returns where things are, for the hover
// and the clicks: { x(t), timeAt(px), from, to }.
const drawSeries = function (chart, result, measure, from, to, range, now = null) {
  const { context, width } = prepare(chart);
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = chart.height - MARGIN.top - MARGIN.bottom;
  const [lo, hi] = range;
  const x = (t) => MARGIN.left + ((t - from) / (to - from)) * plotWidth;
  const y = (v) => MARGIN.top + (1 - (v - lo) / (hi - lo)) * plotHeight;

  // gridlines and their values, and the times along the bottom
  context.font = FONT;
  context.fillStyle = TEXT;
  context.strokeStyle = GRID;
  context.lineWidth = 1;
  const step = niceStep(lo, hi, 4);
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) {
    context.beginPath();
    context.moveTo(MARGIN.left, Math.round(y(v)) + 0.5);
    context.lineTo(width - MARGIN.right, Math.round(y(v)) + 0.5);
    context.stroke();
    context.fillText(`${+v.toFixed(4)}`, MARGIN.left - 6, y(v));
  }
  context.save();
  context.translate(11, MARGIN.top + plotHeight / 2);
  context.rotate(-Math.PI / 2);
  context.textAlign = 'center';
  context.fillText(measure.unit, 0, 0);
  context.restore();
  // (only times inside the recording, and kept inside the chart)
  const length = result.time.length * STEP;
  const tick = niceStep(from, to, Math.max(2, Math.floor(plotWidth / 90)));
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (let t = Math.ceil(from / tick) * tick; t <= to + 1e-9; t += tick) {
    if (t < -1e-9 || t > length + 1e-9) continue;
    const label = clock(Math.max(t, 0));
    const half = context.measureText(label).width / 2;
    const at = Math.min(Math.max(x(t), MARGIN.left + half), width - half - 1);
    context.fillText(label, at, chart.height - MARGIN.bottom + 6);
  }

  // the series: dots for measures that exist only where there is voice,
  // lines broken at gaps for the others
  context.save();
  context.beginPath();
  context.rect(MARGIN.left, MARGIN.top, plotWidth, plotHeight);
  context.clip();
  const first = Math.max(0, Math.floor(from / STEP));
  const last = Math.min(result.time.length - 1, Math.ceil(to / STEP));
  const dense = (last - first) / plotWidth > 2;
  for (const { key, colour } of measure.series) {
    const values = valuesOf(result, measure, key);
    context.fillStyle = colour;
    context.strokeStyle = colour;
    context.lineWidth = 2;
    if (measure.dots) {
      const size = dense ? 1.6 : 2.5;
      for (let k = first; k <= last; k++) {
        if (Number.isNaN(values[k])) continue;
        context.beginPath();
        context.arc(x(k * STEP), y(values[k]), size, 0, 2 * Math.PI);
        context.fill();
      }
    } else {
      context.beginPath();
      let drawing = false;
      for (let k = first; k <= last; k++) {
        if (Number.isNaN(values[k])) {
          drawing = false;
          continue;
        }
        if (drawing) context.lineTo(x(k * STEP), y(values[k]));
        else context.moveTo(x(k * STEP), y(values[k]));
        drawing = true;
      }
      context.lineWidth = dense ? 1 : 2;
      context.stroke();
    }
  }
  // where the recording is
  if (now !== null) {
    context.fillStyle = 'hsl(348deg 100% 60%)';
    context.fillRect(Math.round(x(now)) - 1, MARGIN.top - 4, 2, plotHeight + 8);
  }
  context.restore();

  // the names of the lines at the right, when there is more than one
  if (measure.series.length > 1) {
    context.font = `bold ${FONT}`;
    context.textAlign = 'right';
    context.textBaseline = 'middle';
    for (const { key, label, colour } of measure.series) {
      const centre = quantile(valuesOf(result, measure, key).slice(first, last + 1), 0.5);
      if (Number.isNaN(centre)) continue;
      context.fillStyle = 'rgba(255 255 255 / 0.85)';
      context.fillRect(width - MARGIN.right - 26, y(centre) - 8, 24, 16);
      context.fillStyle = colour;
      context.fillRect(width - MARGIN.right - 34, y(centre) - 4, 8, 8);
      context.fillStyle = TEXT;
      context.fillText(label, width - MARGIN.right - 4, y(centre));
    }
  }

  return {
    x,
    from,
    to,
    timeAt: (px) => from + ((px - MARGIN.left) / plotWidth) * (to - from),
  };
};

// The values at time t, for the tooltip.
const describe = function (result, measure, t) {
  const k = Math.round(t / STEP);
  if (k < 0 || k >= result.time.length) return null;
  const lines = measure.series.map(({ key, label }) => {
    const value = valuesOf(result, measure, key)[k];
    return `${label}: ${Number.isNaN(value) ? 'none' : `${value.toFixed(measure.digits)} ${measure.unit}`}`;
  });
  return [clock(k * STEP), ...lines];
};

// Hovering shows the values under the pointer; clicking plays from there.
const interactive = function (chart, video, result, getLayout) {
  chart.box.addEventListener('pointermove', (event) => {
    const layout = getLayout();
    const bounds = chart.box.getBoundingClientRect();
    const px = event.clientX - bounds.left;
    const t = layout.timeAt(px);
    const lines = t >= layout.from && t <= layout.to ? describe(result, MEASURES[picker.value], t) : null;
    chart.tip.hidden = !lines;
    chart.rule.hidden = !lines;
    if (!lines) return;
    chart.tip.replaceChildren(...lines.map((text, index) => {
      const line = document.createElement(index === 0 ? 'strong' : 'div');
      line.textContent = text;
      return line;
    }));
    chart.rule.style.left = `${px}px`;
    const flip = px > bounds.width - 160;
    chart.tip.style.left = flip ? '' : `${px + 12}px`;
    chart.tip.style.right = flip ? `${bounds.width - px + 12}px` : '';
  });
  chart.box.addEventListener('pointerleave', () => {
    chart.tip.hidden = true;
    chart.rule.hidden = true;
  });
  chart.box.addEventListener('click', (event) => {
    const layout = getLayout();
    const t = layout.timeAt(event.clientX - chart.box.getBoundingClientRect().left);
    if (t < layout.from || t > layout.to) return;
    video.currentTime = Math.max(0, t);
    video.play().catch(() => {});
  });
};

// ---- the vowel chart ----------------------------------------------------------

// F1 against F2, both reversed as phoneticians draw them, so that the
// chart is laid out like the mouth: front vowels on the left, open vowels
// at the bottom. Every voiced frame is a dot; those of the last half
// second played are drawn larger.
const VOWEL_SIZE = 320;
const vowelRanges = { f1: [150, 1100], f2: [500, 3000] };

const drawVowels = function (chart, result, now) {
  const { context, width } = prepare(chart);
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = chart.height - MARGIN.top - MARGIN.bottom - 14;
  const [f1lo, f1hi] = vowelRanges.f1;
  const [f2lo, f2hi] = vowelRanges.f2;
  const x = (f2) => MARGIN.left + ((f2hi - f2) / (f2hi - f2lo)) * plotWidth;
  const y = (f1) => MARGIN.top + ((f1 - f1lo) / (f1hi - f1lo)) * plotHeight;

  context.font = FONT;
  context.strokeStyle = GRID;
  context.fillStyle = TEXT;
  context.lineWidth = 1;
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (let f1 = 200; f1 <= f1hi; f1 += 200) {
    context.beginPath();
    context.moveTo(MARGIN.left, Math.round(y(f1)) + 0.5);
    context.lineTo(width - MARGIN.right, Math.round(y(f1)) + 0.5);
    context.stroke();
    context.fillText(`${f1}`, MARGIN.left - 6, y(f1));
  }
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (let f2 = 500; f2 <= f2hi; f2 += 500) {
    context.beginPath();
    context.moveTo(Math.round(x(f2)) + 0.5, MARGIN.top);
    context.lineTo(Math.round(x(f2)) + 0.5, MARGIN.top + plotHeight);
    context.stroke();
    const half = context.measureText(`${f2}`).width / 2;
    context.fillText(`${f2}`, Math.min(x(f2), width - half - 1), MARGIN.top + plotHeight + 6);
  }
  context.fillText('F2 (Hz), front of the mouth to the left', MARGIN.left + plotWidth / 2, chart.height - 16);
  context.save();
  context.translate(11, MARGIN.top + plotHeight / 2);
  context.rotate(-Math.PI / 2);
  context.fillText('F1 (Hz), more open lower down', 0, -5);
  context.restore();

  const points = [];
  context.save();
  context.beginPath();
  context.rect(MARGIN.left, MARGIN.top, plotWidth, plotHeight);
  context.clip();
  context.fillStyle = 'rgba(67 132 243 / 0.18)';
  for (let k = 0; k < result.time.length; k++) {
    const f1 = result.f1_hz[k];
    const f2 = result.f2_hz[k];
    if (Number.isNaN(result.f0_hz[k]) || Number.isNaN(f1) || Number.isNaN(f2)) continue;
    points.push({ k, px: x(f2), py: y(f1) });
    context.fillRect(x(f2) - 1.5, y(f1) - 1.5, 3, 3);
  }
  // the frames just played
  context.fillStyle = BLUE;
  context.strokeStyle = 'white';
  context.lineWidth = 2;
  for (const { k, px, py } of points) {
    const age = now - k * STEP;
    if (age < 0 || age > 0.5) continue;
    context.beginPath();
    context.arc(px, py, 5, 0, 2 * Math.PI);
    context.stroke();
    context.fill();
  }
  context.restore();
  return points;
};

// ---- the summary --------------------------------------------------------------

const summary = function (result) {
  const voiced = (key) => Array.from(result[key]).filter((_, k) => !Number.isNaN(result.f0_hz[k]));
  const pitch = voiced('f0_hz');
  const low = quantile(pitch, 0.1);
  const high = quantile(pitch, 0.9);
  const length = result.time.length * STEP;
  const rows = [
    ['Length', clock(length)],
    ['Time with voice', `${((100 * pitch.length * STEP) / length).toFixed(1)}%`],
    ['Typical pitch (median)', `${format(quantile(pitch, 0.5), 0)} Hz`],
    ['Pitch range (10th to 90th percentile)',
      `${format(low, 0)} to ${format(high, 0)} Hz, ${format(12 * Math.log2(high / low), 1)} semitones`],
    ['Loudness while speaking (median)', `${format(quantile(voiced('intensity_db'), 0.5), 1)} dB`],
    ['Harmonicity (median)', `${format(quantile(voiced('hnr_db'), 0.5), 1)} dB`],
    ['Jitter (median)', `${format(100 * quantile(voiced('jitter_local'), 0.5), 2)}%`],
    ['Shimmer (median)', `${format(100 * quantile(voiced('shimmer_local'), 0.5), 2)}%`],
    ['Formants F1, F2, F3 (medians)', ['f1_hz', 'f2_hz', 'f3_hz']
      .map((key) => format(quantile(voiced(key), 0.5), 0)).join(', ') + ' Hz'],
    ['Centre of gravity of the spectrum (median)', `${format(quantile(Array.from(result.cog_hz), 0.5), 0)} Hz`],
  ];
  const table = document.createElement('table');
  table.className = 'table is-narrow is-fullwidth phonetics-summary';
  for (const [name, value] of rows) {
    const row = table.insertRow();
    row.insertCell().textContent = name;
    row.insertCell().textContent = value;
  }
  return table;
};

// ---- the page -------------------------------------------------------------------

const heading = function (text) {
  const title = document.createElement('p');
  title.className = 'phonetics-heading';
  title.textContent = text;
  return title;
};

// Draws everything for the chosen measure, and keeps the close-up and the
// vowel chart moving with the recording.
const draw = function () {
  if (!current?.slot.video.isConnected) return;
  const { slot, result } = current;
  const measure = MEASURES[picker.value];
  const length = result.time.length * STEP;
  const all = measure.series.flatMap(({ key }) => valuesOf(result, measure, key));
  let lo = quantile(all, 0.005);
  let hi = quantile(all, 0.995);
  if (Number.isNaN(lo)) [lo, hi] = [0, 1];
  if (hi - lo < 1e-9) [lo, hi] = [lo - 1, hi + 1];
  const pad = 0.05 * (hi - lo);
  slot.range = [lo - pad, hi + pad];
  slot.title.textContent = `${measure.name}, the whole recording`;
  slot.closeTitle.textContent = `${measure.name}, ${CLOSE_UP} seconds around the playhead`;
  slot.overviewLayout = drawSeries(slot.overview, result, measure, 0, length, slot.range);
  slot.window.style.width = `${(100 * CLOSE_UP) / length}%`;
  follow();
};

const follow = function () {
  if (!current?.slot.video.isConnected) return;
  const { slot, result } = current;
  const measure = MEASURES[picker.value];
  const now = slot.video.currentTime;
  const from = now - CLOSE_UP / 2;
  slot.closeLayout = drawSeries(slot.closeUp, result, measure, from, from + CLOSE_UP, slot.range, now);
  slot.playhead.style.left = `${slot.overviewLayout.x(now)}px`;
  slot.window.style.left = `${slot.overviewLayout.x(Math.max(0, from))}px`;
  slot.window.style.width = `${slot.overviewLayout.x(Math.min(from + CLOSE_UP, result.time.length * STEP)) -
    slot.overviewLayout.x(Math.max(0, from))}px`;
  slot.vowelPoints = drawVowels(slot.vowels, result, now);
};

export default {
  setup({ options }) {
    options.innerHTML = `
      <div class="metric-select">
        <div class="select-label">Measure to show:</div>
        <select class="select"></select>
      </div>`;
    picker = options.querySelector('select');
    for (const [key, { short }] of Object.entries(MEASURES)) picker.add(new Option(short, key));
    picker.addEventListener('change', draw);
    window.addEventListener('resize', draw);
  },

  place(item, output) {
    const video = player(item, output);
    const result = document.createElement('div');
    result.className = 'pt-4';
    output.append(result);
    return { video, result };
  },

  // The sound is measured in a worker of its own, as it takes a second or
  // two for every minute of sound.
  async annotate(item, model, { progress }) {
    const samples = await audioSamples(item.url);
    const worker = new Worker(new URL('../app/phonetics-worker.js', import.meta.url), { type: 'module' });
    try {
      return await new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => {
          if (data.type === 'progress') progress(data.fraction);
          else if (data.type === 'done') resolve(data.result);
          else reject(new Error(data.message));
        };
        worker.onerror = (event) => reject(new Error(event.message || 'the measurement stopped'));
        worker.postMessage({ samples, rate: SAMPLE_RATE }, [samples.buffer]);
      });
    } finally {
      worker.terminate();
    }
  },

  show(slot, result) {
    if (result.time.length === 0) {
      slot.result.textContent = 'The recording is too short to measure.';
      return;
    }
    slot.title = heading('');
    slot.overview = chartBox(150, 'The chosen measure over the whole recording');
    slot.playhead = document.createElement('div');
    slot.playhead.className = 'phonetics-playhead';
    slot.window = document.createElement('div');
    slot.window.className = 'phonetics-window';
    slot.overview.box.append(slot.window, slot.playhead);
    slot.closeTitle = heading('');
    slot.closeUp = chartBox(210, 'The chosen measure around the current moment of the recording');
    slot.vowels = chartBox(VOWEL_SIZE, 'The first two formants of every voiced moment, as a vowel chart');
    slot.result.append(
      slot.title, slot.overview.box, slot.closeTitle, slot.closeUp.box,
      heading('The vowel space: F1 and F2 of every moment with voice'), slot.vowels.box,
      heading('Summary'), summary(result),
    );

    current = { slot, result };
    interactive(slot.overview, slot.video, result, () => slot.overviewLayout);
    interactive(slot.closeUp, slot.video, result, () => slot.closeLayout);

    // a dot on the vowel chart tells when it was said; clicking plays it
    slot.vowels.box.addEventListener('pointermove', (event) => {
      const bounds = slot.vowels.box.getBoundingClientRect();
      const px = event.clientX - bounds.left;
      const py = event.clientY - bounds.top;
      let nearest = null;
      let best = 64;
      for (const point of slot.vowelPoints ?? []) {
        const d = (point.px - px) ** 2 + (point.py - py) ** 2;
        if (d < best) {
          best = d;
          nearest = point;
        }
      }
      slot.vowels.tip.hidden = !nearest;
      slot.vowels.box.style.cursor = nearest ? 'pointer' : '';
      slot.vowels.nearest = nearest;
      if (!nearest) return;
      const k = nearest.k;
      slot.vowels.tip.replaceChildren(
        Object.assign(document.createElement('strong'), { textContent: clock(k * STEP) }),
        Object.assign(document.createElement('div'), {
          textContent: `F1 ${result.f1_hz[k].toFixed(0)} Hz, F2 ${result.f2_hz[k].toFixed(0)} Hz`,
        }),
      );
      const flip = px > bounds.width - 180;
      slot.vowels.tip.style.left = flip ? '' : `${px + 12}px`;
      slot.vowels.tip.style.right = flip ? `${bounds.width - px + 12}px` : '';
    });
    slot.vowels.box.addEventListener('pointerleave', () => { slot.vowels.tip.hidden = true; });
    slot.vowels.box.addEventListener('click', () => {
      if (!slot.vowels.nearest) return;
      slot.video.currentTime = slot.vowels.nearest.k * STEP;
      slot.video.play().catch(() => {});
    });

    // move with the recording: smoothly while it plays, and on every jump
    const tick = () => {
      if (!slot.video.isConnected || current?.slot !== slot) return;
      follow();
      if (!slot.video.paused) requestAnimationFrame(tick);
    };
    slot.video.addEventListener('play', () => requestAnimationFrame(tick));
    slot.video.addEventListener('seeked', follow);
    requestAnimationFrame(draw);
  },

  columns: ['path', ...COLUMNS],
  rows: (item, result) => Array.from(result.time, (_, k) =>
    [item.name, ...COLUMNS.map((key) => {
      const value = result[key][k];
      return Number.isNaN(value) ? '' : +value.toFixed(key === 'time' ? 2 : 6);
    })]),
};
