// Phonetic measurement of a recording, every 10 ms, after the methods of
// Praat (Boersma and Weenink) and with the settings of the `praat` annotator
// of the Distant Viewing Toolkit (dvt/praat.py), whose columns the result
// has. The numbers come close to Praat's but are not the same: the
// algorithms are followed as Praat describes them, but not to the last
// detail of its code.
//
// It needs nothing from the browser, so that it can run in a worker and be
// tested outside a page (tests/phonetics.py).
//
//   measure(samples, rate, progress)
//
// samples  the sound, one channel, as numbers between -1 and 1
// rate     samples a second
// progress called now and then with how far along it is, from 0 to 1
//
// returns { time, f0_hz, intensity_db, hnr_db, f1_hz ... f4_hz, b1_hz ...
// b4_hz, cog_hz, spectral_sd_hz, spectral_skewness, spectral_kurtosis,
// spectral_tilt_db_per_khz, jitter_local, shimmer_local }, each a
// Float32Array with a value for every 10 ms from the start, NaN where
// there is nothing to measure (no voice, or too near either end).

export const TIME_STEP = 0.01;

const PITCH_FLOOR = 75;
const PITCH_CEILING = 400;

const FORMANT_CEILING = 5500;
const FORMANT_POLES = 10;      // five formants, of which four are kept
const FORMANT_WINDOW = 0.05;   // Praat's 'window length' of 0.025, doubled
const PREEMPHASIS = 50;
const FORMANT_MARGIN = 50;

const SPECTRUM_WINDOW = 0.05;  // the same for the spectrogram
const SPECTRUM_MAX_HZ = 8000;

const MIN_VOICED_SEC = 0.06;

// Sample i is heard at (i + 0.5) / rate, as in Praat.
const lowIndex = (t, rate) => Math.floor(t * rate - 0.5);
const highIndex = (t, rate) => Math.ceil(t * rate - 0.5);
const nearestIndex = (t, rate) => Math.round(t * rate - 0.5);
const timeOf = (i, rate) => (i + 0.5) / rate;

// ---- Fourier transform --------------------------------------------------

const tables = new Map();

const fftTables = function (n) {
  if (!tables.has(n)) {
    const cos = new Float64Array(n / 2);
    const sin = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      cos[i] = Math.cos((2 * Math.PI * i) / n);
      sin[i] = Math.sin((2 * Math.PI * i) / n);
    }
    const bits = Math.log2(n);
    const reversed = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      reversed[i] = r;
    }
    tables.set(n, { cos, sin, reversed });
  }
  return tables.get(n);
};

// In place; n must be a power of two. The inverse is divided by n.
const fft = function (re, im, inverse = false) {
  const n = re.length;
  const { cos, sin, reversed } = fftTables(n);
  for (let i = 0; i < n; i++) {
    const j = reversed[i];
    if (j > i) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  const sign = inverse ? 1 : -1;
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k++) {
        const wr = cos[k * step];
        const wi = sign * sin[k * step];
        const a = start + k;
        const b = a + half;
        const xr = re[b] * wr - im[b] * wi;
        const xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
};

const powerOfTwo = function (atLeast) {
  let n = 1;
  while (n < atLeast) n *= 2;
  return n;
};

// ---- interpolation --------------------------------------------------------

// The value of y between its samples at x (counted from 0), by sin(x)/x
// interpolation over `depth` samples to either side, as Praat does it.
const sincAt = function (y, x, depth) {
  const left = Math.floor(x);
  const right = left + 1;
  if (x === left) return y[left];
  depth = Math.min(depth, right, y.length - 1 - left);
  if (depth <= 0) return y[Math.round(x)];
  if (depth === 1) return y[left] + (x - left) * (y[right] - y[left]);
  const from = right - depth;
  const to = left + depth;
  const sine = Math.sin(Math.PI * (x - from)) / Math.PI;   // sin(pi (x - i)) alternates in sign
  let sum = 0;
  let sign = 1;
  for (let i = from; i <= to; i++, sign = -sign) {
    const d = x - i;
    const width = i <= left ? x - from + 1 : to - x + 1;
    sum += y[i] * ((sign * sine) / d) * (0.5 + 0.5 * Math.cos((Math.PI * d) / width));
  }
  return sum;
};

// Where between x - 1 and x + 1 the interpolated y is largest, and its
// value there: [where, value].
const sincMaximum = function (y, x, depth) {
  const golden = (Math.sqrt(5) - 1) / 2;
  let a = Math.max(x - 1, 0);
  let b = Math.min(x + 1, y.length - 1);
  let c = b - golden * (b - a);
  let d = a + golden * (b - a);
  let fc = sincAt(y, c, depth);
  let fd = sincAt(y, d, depth);
  for (let iteration = 0; iteration < 24; iteration++) {
    if (fc > fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - golden * (b - a);
      fc = sincAt(y, c, depth);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + golden * (b - a);
      fd = sincAt(y, d, depth);
    }
  }
  const at = (a + b) / 2;
  const best = Math.max(sincAt(y, at, depth), y[x]);
  return best === y[x] ? [x, y[x]] : [at, best];
};

// The sound at another rate, by windowed sin(x)/x interpolation, which also
// takes out what is above the lower of the two Nyquist frequencies.
const resample = function (samples, rate, newRate) {
  const length = Math.round((samples.length * newRate) / rate);
  const out = new Float64Array(length);
  const cutoff = Math.min(1, newRate / rate);
  const half = 32;
  const phases = 512;
  const kernel = new Float64Array(phases * (2 * half + 1));
  for (let p = 0; p < phases; p++) {
    for (let j = -half; j <= half; j++) {
      const d = j - p / phases;
      const sinc = d === 0 ? 1 : Math.sin(Math.PI * cutoff * d) / (Math.PI * cutoff * d);
      const taper = Math.abs(d) >= half + 1 ? 0 : 0.5 + 0.5 * Math.cos((Math.PI * d) / (half + 1));
      kernel[p * (2 * half + 1) + j + half] = cutoff * sinc * taper;
    }
  }
  for (let k = 0; k < length; k++) {
    const u = ((k + 0.5) / newRate) * rate - 0.5;
    let base = Math.floor(u);
    let phase = Math.round((u - base) * phases);
    if (phase === phases) {
      base += 1;
      phase = 0;
    }
    let sum = 0;
    const row = phase * (2 * half + 1) + half;
    for (let j = -half; j <= half; j++) {
      const i = base + j;
      if (i >= 0 && i < samples.length) sum += samples[i] * kernel[row + j];
    }
    out[k] = sum;
  }
  return out;
};

// ---- intensity ------------------------------------------------------------

// The loudness in dB (relative to 20 micropascal, taking 1 as 1 pascal),
// with a Kaiser window 6.4 periods of the pitch floor wide, the mean
// taken out (Praat's Sound: To Intensity).
const intensity = function (samples, rate, times) {
  const halfDuration = 3.2 / PITCH_FLOOR;
  const half = Math.floor(halfDuration * rate);
  const window = new Float64Array(2 * half + 1);
  for (let i = -half; i <= half; i++) {
    const x = i / rate / halfDuration;
    const root = 1 - x * x;
    window[i + half] = root <= 0 ? 0 : besselI0((2 * Math.PI * Math.PI + 0.5) * Math.sqrt(root));
  }
  return times.map((t) => {
    const middle = nearestIndex(t, rate);
    if (middle - half < 0 || middle + half >= samples.length) return NaN;
    let mean = 0;
    for (let i = middle - half; i <= middle + half; i++) mean += samples[i];
    mean /= 2 * half + 1;
    let sum = 0;
    let weights = 0;
    for (let i = -half; i <= half; i++) {
      const value = samples[middle + i] - mean;
      sum += value * value * window[i + half];
      weights += window[i + half];
    }
    const power = sum / weights;
    return power < 1e-30 ? NaN : 10 * Math.log10(power / 4e-10);
  });
};

const besselI0 = function (x) {
  let sum = 1;
  let term = 1;
  for (let k = 1; k < 200; k++) {
    term *= (x / (2 * k)) ** 2;
    sum += term;
    if (term < sum * 1e-16) break;
  }
  return sum;
};

// ---- pitch --------------------------------------------------------------

// The candidates for the pitch of each frame, by Praat's two methods:
// 'ac' (Sound: To Pitch (ac), periods: 3, a Hanning window) or 'cc'
// (Sound: To Harmonicity (cc), periods: 1, cross-correlation). Each frame
// is [{ frequency, strength }, ...] with the unvoiced candidate first
// (frequency 0), or null when the window does not fit, and `intensity`,
// its peak relative to the whole sound's.
const pitchCandidates = function (samples, rate, times, method) {
  const cc = method === 'cc';
  const periods = cc ? 1 : 3;
  const ceiling = cc ? rate / 2 : PITCH_CEILING;
  const voicingThreshold = cc ? 0 : 0.45;
  const octaveCost = cc ? 0 : 0.01;
  const maxCandidates = Math.max(15, Math.floor(ceiling / PITCH_FLOOR));
  const periodSamples = Math.floor(rate / PITCH_FLOOR);
  const halfPeriod = Math.floor(periodSamples / 2) + 1;
  const halfWindow = Math.floor(Math.floor((periods / PITCH_FLOOR) * rate) / 2) - 1;
  const windowSamples = 2 * halfWindow;
  const maximumLag = Math.min(Math.floor(windowSamples / periods) + 2, windowSamples);
  const lags = Math.floor(windowSamples * (cc ? 1 : 0.5));   // how far r is worked out
  const fftSize = powerOfTwo(windowSamples * 1.5);

  let mean = 0;
  for (const value of samples) mean += value;
  mean /= samples.length;
  let globalPeak = 0;
  for (const value of samples) globalPeak = Math.max(globalPeak, Math.abs(value - mean));

  // the Hanning window and its own autocorrelation
  const window = new Float64Array(windowSamples);
  const windowR = new Float64Array(fftSize);
  if (!cc) {
    const re = new Float64Array(fftSize);
    const im = new Float64Array(fftSize);
    for (let i = 0; i < windowSamples; i++) {
      window[i] = 0.5 - 0.5 * Math.cos(((i + 1) * 2 * Math.PI) / (windowSamples + 1));
      re[i] = window[i];
    }
    fft(re, im);
    for (let i = 0; i < fftSize; i++) {
      re[i] = re[i] * re[i] + im[i] * im[i];
      im[i] = 0;
    }
    fft(re, im, true);
    for (let i = 0; i < fftSize; i++) windowR[i] = re[i] / re[0];
  }

  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const r = new Float64Array(2 * lags + 1);   // r[lags + lag]

  const span = cc ? 1 / PITCH_FLOOR + periods / PITCH_FLOOR : periods / PITCH_FLOOR;

  return times.map((t) => {
    if (t - span / 2 < 0 || t + span / 2 > samples.length / rate) return null;
    const left = lowIndex(t, rate);
    const right = left + 1;

    // the mean over a longest period to either side
    const from = Math.max(0, right - periodSamples);
    const to = Math.min(samples.length - 1, left + periodSamples);
    let localMean = 0;
    for (let i = from; i <= to; i++) localMean += samples[i];
    localMean /= 2 * periodSamples;

    const start = right - halfWindow;
    if (start < 0 || start + windowSamples > samples.length) return null;
    let localPeak = 0;
    const peakFrom = Math.max(0, halfWindow - halfPeriod);
    const peakTo = Math.min(windowSamples - 1, halfWindow + halfPeriod - 1);
    for (let j = peakFrom; j <= peakTo; j++) {
      localPeak = Math.max(localPeak, Math.abs(samples[start + j] - localMean));
    }
    const frame = {
      intensity: localPeak > globalPeak ? 1 : localPeak / globalPeak,
      candidates: [{ frequency: 0, strength: 0 }],
    };
    if (localPeak === 0) return frame;

    let reach = lags;   // how many lags r has
    if (cc) {
      // cross-correlation of a period with the stretch `lag` samples later
      const first = Math.max(0, lowIndex(t - span / 2, rate));
      const length = Math.min(maximumLag + windowSamples, samples.length - first);
      reach = Math.min(lags, length - windowSamples);
      let sumX = 0;
      for (let j = 0; j < windowSamples; j++) {
        const x = samples[first + j] - localMean;
        sumX += x * x;
      }
      let sumY = sumX;
      r[lags] = 1;
      for (let lag = 1; lag <= reach; lag++) {
        const y0 = samples[first + lag - 1] - localMean;
        const yZ = samples[first + lag - 1 + windowSamples] - localMean;
        sumY += yZ * yZ - y0 * y0;
        let product = 0;
        for (let j = 0; j < windowSamples; j++) {
          product += (samples[first + j] - localMean) * (samples[first + lag + j] - localMean);
        }
        const value = sumX * sumY > 0 ? product / Math.sqrt(sumX * sumY) : 0;
        r[lags + lag] = value;
        r[lags - lag] = value;
      }
    } else {
      // autocorrelation of the windowed frame, divided by the window's
      re.fill(0);
      im.fill(0);
      for (let j = 0; j < windowSamples; j++) {
        re[j] = (samples[start + j] - localMean) * window[j];
      }
      fft(re, im);
      for (let i = 0; i < fftSize; i++) {
        re[i] = re[i] * re[i] + im[i] * im[i];
        im[i] = 0;
      }
      fft(re, im, true);
      if (re[0] <= 0) return frame;
      r[lags] = 1;
      for (let lag = 1; lag <= lags; lag++) {
        const value = re[lag] / (re[0] * windowR[lag]);
        r[lags + lag] = value;
        r[lags - lag] = value;
      }
    }

    // the strongest maxima of r, each a candidate
    const candidates = frame.candidates;
    const places = [0];
    for (let lag = 2; lag < maximumLag && lag < reach; lag++) {
      const here = r[lags + lag];
      const before = r[lags + lag - 1];
      const after = r[lags + lag + 1];
      if (!(here > 0.5 * voicingThreshold && here > before && here >= after)) continue;
      const dr = 0.5 * (after - before);
      const d2r = 2 * here - before - after;
      const frequency = rate / (lag + dr / d2r);
      let strength = sincAt(r, lags + rate / frequency, 30);
      if (strength > 1) strength = 1 / strength;
      const cost = (f) => octaveCost * Math.log2(PITCH_FLOOR / f);

      let place = 0;
      if (candidates.length < maxCandidates) {
        place = candidates.length;
      } else {
        let weakest = 2;
        for (let i = 1; i < candidates.length; i++) {
          const local = candidates[i].strength - cost(candidates[i].frequency);
          if (local < weakest) {
            weakest = local;
            place = i;
          }
        }
        if (strength - cost(frequency) <= weakest) place = 0;
      }
      if (place) {
        candidates[place] = { frequency, strength };
        places[place] = lag;
      }
    }

    // more precisely, by maximising the interpolated r
    for (let i = 1; i < candidates.length; i++) {
      let [at, value] = sincMaximum(r, lags + places[i], cc ? 70 : 30);
      at -= lags;
      if (value > 1) value = 1 / value;
      candidates[i] = { frequency: rate / at, strength: value };
    }
    return frame;
  });
};

// Praat's path through the candidates: the best candidate of each frame,
// with costs for jumping an octave and for switching between voiced and
// unvoiced. Returns the frequency of each frame, 0 when unvoiced and NaN
// where there is no frame.
const pitchPath = function (frames, { ceiling, silenceThreshold, voicingThreshold,
  octaveCost, octaveJumpCost, voicedUnvoicedCost }) {
  const voiced = (f) => f > 0 && f < ceiling;
  const out = new Float64Array(frames.length).fill(NaN);
  const first = frames.findIndex((frame) => frame !== null);
  if (first < 0) return { frequencies: out, strengths: out };
  let last = first;
  while (last + 1 < frames.length && frames[last + 1] !== null) last += 1;

  const deltas = [];
  const backs = [];
  for (let i = first; i <= last; i++) {
    const { intensity: peak, candidates } = frames[i];
    let unvoiced = silenceThreshold <= 0 ? 0 : 2 - peak / (silenceThreshold / (1 + voicingThreshold));
    unvoiced = voicingThreshold + Math.max(0, unvoiced);
    const delta = candidates.map(({ frequency, strength }) =>
      voiced(frequency) ? strength - octaveCost * Math.log2(ceiling / frequency) : unvoiced);
    const back = new Int32Array(candidates.length);
    if (i > first) {
      const before = frames[i - 1].candidates;
      const previous = deltas[deltas.length - 1];
      for (let j = 0; j < candidates.length; j++) {
        const f2 = candidates[j].frequency;
        let best = -Infinity;
        let place = 0;
        for (let k = 0; k < before.length; k++) {
          const f1 = before[k].frequency;
          let cost;
          if (!voiced(f2)) cost = voiced(f1) ? voicedUnvoicedCost : 0;
          else if (!voiced(f1)) cost = voicedUnvoicedCost;
          else cost = octaveJumpCost * Math.abs(Math.log2(f1 / f2));
          const value = previous[k] - cost + delta[j];
          if (value > best) {
            best = value;
            place = k;
          }
        }
        delta[j] = best;
        back[j] = place;
      }
    }
    deltas.push(delta);
    backs.push(back);
  }

  const strengths = new Float64Array(frames.length).fill(NaN);
  const end = deltas[deltas.length - 1];
  let place = 0;
  for (let j = 1; j < end.length; j++) if (end[j] > end[place]) place = j;
  for (let i = last; i >= first; i--) {
    const { frequency, strength } = frames[i].candidates[place];
    out[i] = voiced(frequency) ? frequency : 0;
    strengths[i] = strength;
    place = backs[i - first][place];
  }
  return { frequencies: out, strengths };
};

// ---- formants ---------------------------------------------------------------

// Linear prediction coefficients by Burg's method, as in Praat:
// x[n] is predicted as a[1] x[n-1] + ... + a[m] x[n-m].
const burg = function (x, m) {
  const n = x.length;
  const a = new Float64Array(m + 1);
  const aa = new Float64Array(m + 1);
  const b1 = new Float64Array(n + 1);
  const b2 = new Float64Array(n + 1);
  let power = 0;
  for (let j = 0; j < n; j++) power += x[j] * x[j];
  if (power <= 0) return null;
  b1[1] = x[0];
  b2[n - 1] = x[n - 1];
  for (let j = 2; j <= n - 1; j++) b1[j] = b2[j - 1] = x[j - 1];
  for (let i = 1; i <= m; i++) {
    let num = 0;
    let den = 0;
    for (let j = 1; j <= n - i; j++) {
      num += b1[j] * b2[j];
      den += b1[j] * b1[j] + b2[j] * b2[j];
    }
    if (den <= 0) return null;
    a[i] = (2 * num) / den;
    for (let j = 1; j <= i - 1; j++) a[j] = aa[j] - a[i] * aa[i - j];
    if (i < m) {
      for (let j = 1; j <= i; j++) aa[j] = a[j];
      for (let j = 1; j <= n - i - 1; j++) {
        b1[j] -= aa[i] * b2[j];
        b2[j] = b2[j + 1] - aa[i] * b1[j + 1];
      }
    }
  }
  return a;
};

// The roots of c[0] + c[1] z + ... + c[n] z^n, by the Aberth-Ehrlich method.
const roots = function (c) {
  const n = c.length - 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const angle = (2 * Math.PI * k) / n + 0.4;
    re[k] = 0.9 * Math.cos(angle);
    im[k] = 0.9 * Math.sin(angle);
  }
  for (let iteration = 0; iteration < 500; iteration++) {
    let moved = 0;
    for (let k = 0; k < n; k++) {
      let pr = c[n];
      let pi = 0;
      let dr = 0;
      let di = 0;
      for (let j = n - 1; j >= 0; j--) {
        const ndr = dr * re[k] - di * im[k] + pr;
        di = dr * im[k] + di * re[k] + pi;
        dr = ndr;
        const npr = pr * re[k] - pi * im[k] + c[j];
        pi = pr * im[k] + pi * re[k];
        pr = npr;
      }
      const den = dr * dr + di * di;
      if (den === 0) continue;
      const rr = (pr * dr + pi * di) / den;
      const ri = (pi * dr - pr * di) / den;
      let sr = 0;
      let si = 0;
      for (let j = 0; j < n; j++) {
        if (j === k) continue;
        const xr = re[k] - re[j];
        const xi = im[k] - im[j];
        const m = xr * xr + xi * xi;
        sr += xr / m;
        si -= xi / m;
      }
      const ar = 1 - (rr * sr - ri * si);
      const ai = -(rr * si + ri * sr);
      const am = ar * ar + ai * ai;
      const wr = (rr * ar + ri * ai) / am;
      const wi = (ri * ar - rr * ai) / am;
      re[k] -= wr;
      im[k] -= wi;
      moved = Math.max(moved, Math.hypot(wr, wi));
    }
    if (moved < 1e-13) break;
  }
  return { re, im };
};

// The first four formants of each frame and their bandwidths, by Burg's
// method on the sound at twice the formant ceiling, pre-emphasised from
// 50 Hz, with a Gaussian window (Praat's Sound: To Formant (burg)).
const formants = function (samples, rate, times) {
  const newRate = 2 * FORMANT_CEILING;
  const x = resample(samples, rate, newRate);
  const factor = Math.exp((-2 * Math.PI * PREEMPHASIS) / newRate);
  for (let i = x.length - 1; i >= 1; i--) x[i] -= factor * x[i - 1];

  const windowSamples = Math.floor(FORMANT_WINDOW * newRate);
  const half = Math.floor(windowSamples / 2);
  const window = new Float64Array(windowSamples);
  const edge = Math.exp(-12);
  const middle = 0.5 * (windowSamples + 1);
  for (let i = 1; i <= windowSamples; i++) {
    const phase = (i - middle) / (windowSamples + 1);
    window[i - 1] = (Math.exp(-48 * phase * phase) - edge) / (1 - edge);
  }
  const nyquist = newRate / 2;
  const frame = new Float64Array(windowSamples);

  return times.map((t) => {
    const start = lowIndex(t, newRate) + 1 - half;
    if (start < 0 || start + windowSamples > x.length) return null;
    for (let j = 0; j < windowSamples; j++) frame[j] = x[start + j] * window[j];
    const a = burg(frame, FORMANT_POLES);
    if (a === null) return [];
    const c = new Float64Array(FORMANT_POLES + 1);
    for (let k = 0; k < FORMANT_POLES; k++) c[k] = -a[FORMANT_POLES - k];
    c[FORMANT_POLES] = 1;
    const { re, im } = roots(c);
    const found = [];
    for (let k = 0; k < FORMANT_POLES; k++) {
      if (im[k] < 0) continue;
      let size = re[k] * re[k] + im[k] * im[k];
      if (size > 1) size = 1 / size;   // a root outside the unit circle is reflected in it
      const frequency = (Math.abs(Math.atan2(im[k], re[k])) * nyquist) / Math.PI;
      if (frequency >= FORMANT_MARGIN && frequency <= nyquist - FORMANT_MARGIN) {
        found.push({ frequency, bandwidth: (-Math.log(size) * nyquist) / Math.PI });
      }
    }
    return found.sort((p, q) => p.frequency - q.frequency);
  });
};

// ---- spectrum -------------------------------------------------------------

// The shape of the spectrum up to 8 kHz of a Gaussian window 50 ms wide
// (Praat's Sound: To Spectrogram): its centre of gravity, spread, skewness
// and kurtosis, and the slope of a line through it in dB.
const spectralShape = function (samples, rate, times) {
  const windowSamples = Math.floor(SPECTRUM_WINDOW * rate);
  const half = Math.floor(windowSamples / 2);
  const window = new Float64Array(windowSamples);
  const edge = Math.exp(-12);
  const middle = 0.5 * (windowSamples + 1);
  for (let i = 1; i <= windowSamples; i++) {
    const phase = (i - middle) / (SPECTRUM_WINDOW * rate);
    window[i - 1] = (Math.exp(-48 * phase * phase) - edge) / (1 - edge);
  }
  const fftSize = powerOfTwo(windowSamples);
  const binHz = rate / fftSize;
  const bins = Math.min(Math.floor(Math.min(SPECTRUM_MAX_HZ, rate / 2) / binHz), fftSize / 2);
  const khz = new Float64Array(bins);
  for (let k = 0; k < bins; k++) khz[k] = (k * binHz) / 1000;
  let meanKhz = 0;
  for (const value of khz) meanKhz += value;
  meanKhz /= bins;
  let spreadKhz = 0;
  for (const value of khz) spreadKhz += (value - meanKhz) ** 2;

  const re = new Float64Array(fftSize);
  const im = new Float64Array(fftSize);
  const power = new Float64Array(bins);
  const none = { cog: NaN, sd: NaN, skewness: NaN, kurtosis: NaN, tilt: NaN };

  return times.map((t) => {
    const start = lowIndex(t, rate) + 1 - half;
    if (start < 0 || start + windowSamples > samples.length) return none;
    re.fill(0);
    im.fill(0);
    for (let j = 0; j < windowSamples; j++) re[j] = samples[start + j] * window[j];
    fft(re, im);
    let total = 0;
    for (let k = 0; k < bins; k++) {
      // in Pa^2/Hz, as Praat's spectrogram is
      power[k] = ((re[k] * re[k] + im[k] * im[k]) * 2) / (rate * windowSamples * 0.4);
      total += power[k];
    }
    if (total <= 0) return none;
    let cog = 0;
    for (let k = 0; k < bins; k++) cog += k * binHz * power[k];
    cog /= total;
    let m2 = 0;
    let m3 = 0;
    let m4 = 0;
    for (let k = 0; k < bins; k++) {
      const d = k * binHz - cog;
      m2 += d * d * power[k];
      m3 += d * d * d * power[k];
      m4 += d * d * d * d * power[k];
    }
    m2 /= total;
    m3 /= total;
    m4 /= total;
    const sd = Math.sqrt(m2);
    const scale = sd > 0 ? sd : 1;
    let meanDb = 0;
    for (let k = 0; k < bins; k++) meanDb += 10 * Math.log10(Math.max(power[k], 1e-20));
    meanDb /= bins;
    let slope = 0;
    for (let k = 0; k < bins; k++) {
      slope += (khz[k] - meanKhz) * (10 * Math.log10(Math.max(power[k], 1e-20)) - meanDb);
    }
    return {
      cog, sd,
      skewness: m3 / scale ** 3,
      kurtosis: m4 / scale ** 4 - 3,
      tilt: slope / spreadKhz,
    };
  });
};

// ---- jitter and shimmer -----------------------------------------------------

// The pitch at time t from frames TIME_STEP apart from t1, as Praat's
// linear interpolation gives it: undefined when the nearest frame is
// unvoiced.
const pitchAt = function (f0, t1, t) {
  const index = (t - t1) / TIME_STEP;
  const near = Math.round(index);
  if (near < 0 || near >= f0.length || !(f0[near] > 0)) return NaN;
  const far = index >= near ? near + 1 : near - 1;
  if (far < 0 || far >= f0.length || !(f0[far] > 0)) return f0[near];
  return f0[near] + (index - near) * (f0[far] - f0[near]) * (far > near ? 1 : -1);
};

// The time of the largest swing (up or down) between tmin and tmax, made
// more precise by fitting a parabola through it.
const extremum = function (samples, rate, tmin, tmax) {
  const from = Math.max(0, lowIndex(tmin, rate));
  const to = Math.min(samples.length - 1, highIndex(tmax, rate));
  let best = from;
  for (let i = from; i <= to; i++) if (Math.abs(samples[i]) > Math.abs(samples[best])) best = i;
  if (best > 0 && best < samples.length - 1) {
    const a = Math.abs(samples[best - 1]);
    const b = Math.abs(samples[best]);
    const c = Math.abs(samples[best + 1]);
    const d2 = a - 2 * b + c;
    if (d2 < 0) return timeOf(best + (0.5 * (a - c)) / d2, rate);
  }
  return timeOf(best, rate);
};

// Praat's Sound_findMaximumCorrelation: the time between tmin and tmax
// whose period looks most like the period around t.
const bestMatch = function (samples, rate, t, period, tmin, tmax) {
  const half = period / 2;
  const left1 = nearestIndex(t - half, rate);
  const right1 = nearestIndex(t + half, rate);
  const first = lowIndex(tmin - half, rate);
  const last = highIndex(tmax - half, rate);
  let r1 = 0;
  let r2 = 0;
  let r3 = 0;
  let best = -1;
  let bestR1 = 0;
  let bestR3 = 0;
  let at = 0;
  let peak = 0;
  for (let left2 = first; left2 <= last; left2++) {
    let norm1 = 0;
    let norm2 = 0;
    let product = 0;
    let localPeak = 0;
    for (let i1 = left1, i2 = left2; i1 <= right1; i1++, i2++) {
      if (i1 < 0 || i1 >= samples.length || i2 < 0 || i2 >= samples.length) continue;
      const a = samples[i1];
      const b = samples[i2];
      norm1 += a * a;
      norm2 += b * b;
      product += a * b;
      localPeak = Math.max(localPeak, Math.abs(b));
    }
    r1 = r2;
    r2 = r3;
    r3 = product !== 0 ? product / Math.sqrt(norm1 * norm2) : 0;
    if (r2 > best && r2 >= r1 && r2 >= r3) {
      best = r2;
      bestR1 = r1;
      bestR3 = r3;
      at = left2 - 1;
      peak = localPeak;
    }
  }
  if (best > -1) {
    const d2r = 2 * best - bestR1 - bestR3;
    if (d2r !== 0) {
      const dr = 0.5 * (bestR3 - bestR1);
      best += (0.5 * dr * dr) / d2r;
      at += dr / d2r;
    }
  }
  return { correlation: best, time: t + (at - left1) / rate, peak };
};

// The glottal pulses: one moment in every period of every voiced stretch,
// found by matching each period with the next (Praat's Sound & Pitch: To
// PointProcess (cc)).
const pulses = function (samples, rate, f0, t1) {
  let globalPeak = 0;
  for (const value of samples) globalPeak = Math.max(globalPeak, Math.abs(value));
  const points = [];
  let i = 0;
  while (i < f0.length) {
    if (!(f0[i] > 0)) {
      i += 1;
      continue;
    }
    let j = i;
    while (j + 1 < f0.length && f0[j + 1] > 0) j += 1;
    const tleft = Math.max(0, t1 + (i - 0.5) * TIME_STEP);
    const tright = Math.min(samples.length / rate, t1 + (j + 0.5) * TIME_STEP);
    i = j + 1;

    const middle = (tleft + tright) / 2;
    const f0middle = pitchAt(f0, t1, middle);
    if (!(f0middle > 0)) continue;
    const first = extremum(samples, rate, middle - 0.5 / f0middle, middle + 0.5 / f0middle);
    const found = [first];
    let addedRight = -Infinity;

    let t = first;
    for (;;) {
      const f = pitchAt(f0, t1, t);
      if (!(f > 0)) break;
      const match = bestMatch(samples, rate, t, 1 / f, t - 1.2 / f, t - 0.8 / f);
      t = match.correlation === -1 ? t - 1 / f : match.time;
      if (t < tleft) {
        if (match.correlation > 0.7 && match.peak > 0.023333 * globalPeak && t - addedRight > 0.8 / f) {
          found.push(t);
        }
        break;
      }
      if (match.correlation > 0.3 && (match.peak === 0 || match.peak > 0.01 * globalPeak)) {
        found.push(t);
      }
    }
    t = first;
    for (;;) {
      const f = pitchAt(f0, t1, t);
      if (!(f > 0)) break;
      const match = bestMatch(samples, rate, t, 1 / f, t + 0.8 / f, t + 1.2 / f);
      t = match.correlation === -1 ? t + 1 / f : match.time;
      if (t > tright) {
        if (match.correlation > 0.7 && match.peak > 0.023333 * globalPeak) found.push(t);
        break;
      }
      if (match.correlation > 0.3 && (match.peak === 0 || match.peak > 0.01 * globalPeak)) {
        found.push(t);
        addedRight = t;
      }
    }
    points.push(...found);
  }
  return points.sort((a, b) => a - b);
};

const PERIOD_FLOOR = 0.0001;
const PERIOD_CEILING = 0.02;
const PERIOD_FACTOR = 1.3;
const AMPLITUDE_FACTOR = 1.6;

const isPeriod = (p) => p >= PERIOD_FLOOR && p <= PERIOD_CEILING;

// Praat's Get jitter (local) between tmin and tmax.
const jitter = function (points) {
  if (points.length < 3) return NaN;
  let periods = points.length - 1;
  let sum = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p1 = points[i] - points[i - 1];
    const p2 = points[i + 1] - points[i];
    if (isPeriod(p1) && isPeriod(p2) && Math.max(p1 / p2, p2 / p1) <= PERIOD_FACTOR) {
      sum += Math.abs(p1 - p2);
    } else {
      periods -= 1;
    }
  }
  if (periods < 2) return NaN;
  let count = 0;
  let total = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[i + 1] - points[i];
    if (isPeriod(p)) {
      total += p;
      count += 1;
    }
  }
  return count > 0 ? sum / (periods - 1) / (total / count) : NaN;
};

// Praat's Get shimmer (local) between tmin and tmax: the amplitude of each
// period is its root mean square under a Hann window.
const shimmer = function (samples, rate, points) {
  if (points.length < 3) return NaN;
  const peaks = [];
  for (let i = 1; i < points.length - 1; i++) {
    const p1 = points[i] - points[i - 1];
    const p2 = points[i + 1] - points[i];
    if (!(isPeriod(p1) && isPeriod(p2) && Math.max(p1 / p2, p2 / p1) <= PERIOD_FACTOR)) continue;
    const t = points[i];
    const from = Math.max(0, lowIndex(t - 0.2 * p1, rate));
    const to = Math.min(samples.length - 1, highIndex(t + 0.2 * p2, rate));
    let sum = 0;
    let weights = 0;
    for (let k = from; k <= to; k++) {
      const s = timeOf(k, rate);
      const width = s < t ? 0.2 * p1 : 0.2 * p2;
      const w = 0.5 + 0.5 * Math.cos((Math.PI * (s - t)) / width);
      sum += (samples[k] * w) ** 2;
      weights += w * w;
    }
    const peak = Math.sqrt(sum / weights);
    if (peak > 0) peaks.push([t, peak]);
  }
  let count = 0;
  let numerator = 0;
  for (let i = 1; i < peaks.length; i++) {
    const p = peaks[i][0] - peaks[i - 1][0];
    if (!isPeriod(p)) continue;
    const a1 = peaks[i - 1][1];
    const a2 = peaks[i][1];
    if (Math.max(a1 / a2, a2 / a1) <= AMPLITUDE_FACTOR) {
      numerator += Math.abs(a1 - a2);
      count += 1;
    }
  }
  if (count < 1) return NaN;
  let mean = 0;
  for (const [, peak] of peaks) mean += peak;
  mean /= peaks.length;
  return mean === 0 ? NaN : numerator / count / mean;
};

// ---- all together -------------------------------------------------------------

// Praat measures each thing in frames TIME_STEP apart, centred in the sound
// and as many as fit a window of the given length: the time of the first
// frame and how many there are, worked out as Praat does, so that they
// fall on the same side of the grid as Praat's.
const framesFor = function (length, rate, window) {
  const dx = 1 / rate;
  const duration = dx * length;
  const middle = 0.5 * dx - 0.5 * dx + 0.5 * duration;
  const count = Math.max(Math.floor((duration - window) / TIME_STEP) + 1, 0);
  return { t1: middle - 0.5 * (count * TIME_STEP) + 0.5 * TIME_STEP, count };
};

// The spectrogram works out its first frame in another way.
const spectrogramFrames = function (length, rate, window) {
  const dx = 1 / rate;
  const count = Math.max(Math.floor((dx * length - window) / TIME_STEP) + 1, 0);
  return { t1: 0.5 * dx + 0.5 * ((length - 1) * dx - (count - 1) * TIME_STEP), count };
};

// Rounding as numpy's rint does: halves to the even neighbour.
const rint = function (x) {
  const r = Math.round(x);
  return r - x === 0.5 && r % 2 !== 0 ? r - 1 : r;
};

const timesFrom = ({ t1, count }) => Array.from({ length: count }, (_, k) => t1 + k * TIME_STEP);

// Values of frames from t1 on the grid of TIME_STEP from 0, taking the
// nearest frame, NaN beyond the frames, as dvt does.
const onGrid = function (values, t1, count) {
  const out = new Float32Array(count).fill(NaN);
  for (let k = 0; k < count; k++) {
    const index = rint((k * TIME_STEP - t1) / TIME_STEP);
    if (index >= 0 && index < values.length) out[k] = values[index];
  }
  return out;
};

// The same, interpolating linearly between the two frames around each time
// where both have a value (Praat's Get value at time, used for formants).
const betweenOnGrid = function (values, t1, count) {
  const out = new Float32Array(count).fill(NaN);
  for (let k = 0; k < count; k++) {
    const index = (k * TIME_STEP - t1) / TIME_STEP;
    const near = Math.round(index);
    if (near < 0 || near >= values.length || Number.isNaN(values[near])) continue;
    const far = index >= near ? near + 1 : near - 1;
    const other = far >= 0 && far < values.length ? values[far] : NaN;
    out[k] = Number.isNaN(other) ? values[near] : values[near] + Math.abs(index - near) * (other - values[near]);
  }
  return out;
}

export function measure(samples, rate, progress = () => {}) {
  const duration = samples.length / rate;
  const count = Math.ceil(duration / TIME_STEP - 1e-9);
  const times = Array.from({ length: count }, (_, k) => k * TIME_STEP);
  const out = { time: Float32Array.from(times) };

  // pitch
  const pitchFrames = framesFor(samples.length, rate, 3 / PITCH_FLOOR);
  const { frequencies: f0 } = pitchPath(pitchCandidates(samples, rate, timesFrom(pitchFrames), 'ac'), {
    ceiling: PITCH_CEILING,
    silenceThreshold: 0.03,
    voicingThreshold: 0.45,
    octaveCost: 0.01,
    octaveJumpCost: 0.35,
    voicedUnvoicedCost: 0.14,
  });
  out.f0_hz = onGrid(f0.map((f) => (f > 0 ? f : NaN)), pitchFrames.t1, count);
  progress(0.25);

  // intensity
  const loudness = framesFor(samples.length, rate, 6.4 / PITCH_FLOOR);
  out.intensity_db = onGrid(intensity(samples, rate, timesFrom(loudness)), loudness.t1, count);
  progress(0.3);

  // harmonics-to-noise ratio
  const harmonicFrames = framesFor(samples.length, rate, 2 / PITCH_FLOOR);
  const harmonic = pitchPath(pitchCandidates(samples, rate, timesFrom(harmonicFrames), 'cc'), {
    ceiling: rate / 2,
    silenceThreshold: 0.1,
    voicingThreshold: 0,
    octaveCost: 0,
    octaveJumpCost: 0,
    voicedUnvoicedCost: 0,
  });
  const hnr = harmonic.frequencies.map((f, k) => {
    const r = harmonic.strengths[k];
    if (!(f > 0) || r < 1e-15) return NaN;
    return r > 1 - 1e-15 ? 150 : 10 * Math.log10(r / (1 - r));
  });
  out.hnr_db = onGrid(hnr, harmonicFrames.t1, count);
  progress(0.6);

  // formants
  const formantFrames = framesFor(Math.round(duration * 2 * FORMANT_CEILING), 2 * FORMANT_CEILING, FORMANT_WINDOW);
  const tracks = formants(samples, rate, timesFrom(formantFrames));
  for (let n = 1; n <= 4; n++) {
    const pick = (key) => tracks.map((found) => found?.[n - 1]?.[key] ?? NaN);
    out[`f${n}_hz`] = betweenOnGrid(pick('frequency'), formantFrames.t1, count);
    out[`b${n}_hz`] = betweenOnGrid(pick('bandwidth'), formantFrames.t1, count);
  }
  progress(0.85);

  // the shape of the spectrum
  const spectrumFrames = spectrogramFrames(samples.length, rate, SPECTRUM_WINDOW);
  const shape = spectralShape(samples, rate, timesFrom(spectrumFrames));
  const spectral = (key) => onGrid(shape.map((s) => s[key]), spectrumFrames.t1, count);
  out.cog_hz = spectral('cog');
  out.spectral_sd_hz = spectral('sd');
  out.spectral_skewness = spectral('skewness');
  out.spectral_kurtosis = spectral('kurtosis');
  out.spectral_tilt_db_per_khz = spectral('tilt');
  progress(0.9);

  // jitter and shimmer for each voiced stretch of at least 60 ms, from the
  // pulses in it
  out.jitter_local = new Float32Array(count).fill(NaN);
  out.shimmer_local = new Float32Array(count).fill(NaN);
  const points = pulses(samples, rate, f0, pitchFrames.t1);
  const least = Math.max(2, Math.round(MIN_VOICED_SEC / TIME_STEP));
  const voiced = out.f0_hz;
  let k = 0;
  while (k < count) {
    if (Number.isNaN(voiced[k])) {
      k += 1;
      continue;
    }
    let end = k;
    while (end < count && !Number.isNaN(voiced[end])) end += 1;
    if (end - k >= least) {
      const t0 = times[k];
      const t1 = times[end - 1] + TIME_STEP;
      const inside = points.filter((t) => t >= t0 && t <= t1);
      out.jitter_local.fill(jitter(inside), k, end);
      out.shimmer_local.fill(shimmer(samples, rate, inside), k, end);
    }
    k = end;
  }
  progress(1);
  return out;
}
