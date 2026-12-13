import { gallery, ranked, imagePixels } from '../app/views.js';

// The properties that can be sorted by: result key -> name in the list.
const METRICS = {
  avgBrightness: 'Brightness',
  avgSaturation: 'Saturation',
  red: 'Red Percentage',
  orange: 'Orange Percentage',
  yellow: 'Yellow Percentage',
  green: 'Green Percentage',
  blue: 'Blue Percentage',
  purple: 'Purple Percentage',
  black: 'Black Percentage',
  white: 'White Percentage',
  grey: 'Grey Percentage',
  avgDiagDiff: 'Edges',
};

// the colour family of a pixel from its hue (0-360), saturation and
// brightness (both 0-1)
const colourName = function (hue, saturation, brightness) {
  if (brightness < 0.1) return 'black';
  if (saturation < 0.15) return brightness > 0.9 ? 'white' : 'grey';
  if (hue < 15 || hue >= 345) return 'red';
  if (hue < 45) return 'orange';
  if (hue < 75) return 'yellow';
  if (hue < 150) return 'green';
  if (hue < 270) return 'blue';
  return 'purple';
};

// Average brightness and saturation, and the share of pixels in each colour
// family. All values are between 0 and 1.
const colourMetrics = function ({ data }) {
  const counts = { red: 0, orange: 0, yellow: 0, green: 0, blue: 0, purple: 0, black: 0, white: 0, grey: 0 };
  const pixels = data.length / 4;
  let totalBrightness = 0;
  let totalSaturation = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;

    const max = Math.max(r, g, b);
    const delta = max - Math.min(r, g, b);
    const saturation = max === 0 ? 0 : delta / max;

    let hue = 0;
    if (delta !== 0) {
      if (max === r) hue = ((g - b) / delta) % 6;
      else if (max === g) hue = (b - r) / delta + 2;
      else hue = (r - g) / delta + 4;
      hue *= 60;
      if (hue < 0) hue += 360;
    }

    totalBrightness += max;
    totalSaturation += saturation;
    counts[colourName(hue, saturation, max)] += 1;
  }

  for (const name of Object.keys(counts)) counts[name] /= pixels;
  return {
    avgBrightness: totalBrightness / pixels,
    avgSaturation: totalSaturation / pixels,
    ...counts,
  };
};

// How much the image changes from each pixel to the one diagonally below
// it, in greyscale, averaged over the image: high for busy images with many
// edges. Between 0 and 1.
const edgeMetric = function ({ data, width, height }) {
  const grey = (i) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  let total = 0;

  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const here = (y * width + x) * 4;
      const diagonal = ((y + 1) * width + (x + 1)) * 4;
      total += Math.abs(grey(here) - grey(diagonal));
    }
  }
  return total / ((width - 1) * (height - 1)) / 255;
};

export default {
  async annotate(item) {
    const pixels = await imagePixels(item.url);
    return { ...colourMetrics(pixels), avgDiagDiff: edgeMetric(pixels) };
  },

  // a list of properties and the images sorted by the chosen one
  finish(output, results) {
    const picker = document.createElement('div');
    picker.className = 'metric-select';
    picker.innerHTML = `
      <span class="pr-3"><strong>Select a property to sort by:</strong></span>
      <select class="select"></select>`;

    const select = picker.querySelector('select');
    for (const [key, name] of Object.entries(METRICS)) select.add(new Option(name, key));
    output.append(picker);

    let grid;
    const draw = () => {
      const scores = results.map(({ result }) => result[select.value]);
      grid = gallery(output, ranked(results, scores), { grid, highlightFirst: true });
    };
    select.addEventListener('change', draw);
    draw();
  },

  columns: [
    'path', 'brightness', 'saturation', 'edge_score', 'red', 'orange', 'yellow',
    'green', 'blue', 'purple', 'black', 'white', 'grey',
  ],
  rows: (item, m) => [[
    item.name, m.avgBrightness, m.avgSaturation, m.avgDiagDiff, m.red, m.orange,
    m.yellow, m.green, m.blue, m.purple, m.black, m.white, m.grey,
  ]],
};
