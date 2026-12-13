// Pieces of output that several tools share.

// An image with its caption and an empty line for the result. Returns the
// parts a tool may want to fill in: { root, frame, result }, where `frame`
// wraps the image tightly (for overlays) and `result` is the result line.
export function imageCard(item, output) {
  const root = document.createElement('div');
  root.innerHTML = `
    <div class="image-container">
      <div class="inner-image"><img class="inner-image-img" alt="" /></div>
    </div>
    <p class="output-label"></p>
    <span class="output-result"></span>`;

  root.querySelector('img').src = item.url;

  const label = root.querySelector('.output-label');
  if (item.caption) label.innerHTML = item.caption;
  else label.textContent = item.name;

  output.append(root);
  return {
    root,
    frame: root.querySelector('.inner-image'),
    result: root.querySelector('.output-result'),
  };
}

// Colours for overlays (boxes, masks), as [red, green, blue].
const COLOURS = [
  [234, 76, 76],   // red
  [28, 180, 129],  // sea green
  [234, 155, 21],  // orange
  [67, 132, 243],  // blue
  [243, 117, 36],  // orange-red
  [145, 98, 243],  // purple
  [21, 178, 208],  // cyan
  [132, 197, 33],  // lime
];

export const colour = (index) => COLOURS[index % COLOURS.length];

// A box to lay over an image, with a tag at its top-left corner. `box` is
// { xmin, ymin, xmax, ymax } as fractions of the image's width and height.
export function boxFrame(box, text, rgb) {
  const paint = `rgb(${rgb.join(' ')})`;
  const frame = document.createElement('div');
  frame.className = 'bounding-box';
  Object.assign(frame.style, {
    borderColor: paint,
    left: `${100 * box.xmin}%`,
    top: `${100 * box.ymin}%`,
    width: `${100 * (box.xmax - box.xmin)}%`,
    height: `${100 * (box.ymax - box.ymin)}%`,
  });

  const tag = document.createElement('span');
  tag.className = 'bounding-box-label';
  tag.textContent = text;
  tag.style.backgroundColor = paint;
  frame.append(tag);
  return frame;
}

// A canvas to lay over an image, with one segment of the image filled in
// the given colour. mask is { data, width, height }, where a pixel is 0
// outside the segment.
export function maskCanvas(mask, [red, green, blue]) {
  const canvas = document.createElement('canvas');
  canvas.className = 'segment-canvas';
  canvas.width = mask.width;
  canvas.height = mask.height;

  const context = canvas.getContext('2d');
  const image = context.createImageData(mask.width, mask.height);
  for (let i = 0; i < mask.data.length; i++) {
    if (mask.data[i] !== 0) image.data.set([red, green, blue, 255], 4 * i);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

// A list of labels with their scores, each score drawn as a bar.
//
//   heading   what the list is ('Predicted Categories')
//   rows      [{ label, score, rgb }]: score from 0 to 1; rgb, if given, is
//             the colour of the bar as [red, green, blue]
//
// Returns { root, lines }: the element to show and its line for each row.
export function scoreBars(heading, rows) {
  const root = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = heading;
  const list = document.createElement('div');
  list.className = 'score-bars';
  root.append(title, list);

  const lines = rows.map(({ label, score, rgb }) => {
    const line = document.createElement('div');
    line.className = 'score-line';
    line.innerHTML = `
      <span class="score-label"></span>
      <span class="score-bar"><span></span></span>
      <span class="score-number">${(100 * score).toFixed(2)}%</span>`;
    line.querySelector('.score-label').textContent = label;
    const bar = line.querySelector('.score-bar span');
    bar.style.width = `${Math.min(Math.max(100 * score, 0), 100)}%`;
    if (rgb) bar.style.backgroundColor = `rgb(${rgb.join(' ')})`;
    list.append(line);
    return line;
  });
  return { root, lines };
}

// show an image at full size, in the dialog every tool page has
export function enlarge(item) {
  document.getElementById('modal-image-img').src = item.url;
  const caption = document.getElementById('modal-image-caption');
  if (item.caption) caption.innerHTML = item.caption;
  else caption.textContent = item.name;
  document.getElementById('modal-image').classList.add('is-active');
}

// A grid of thumbnails, each with a number under it, in the order given.
// Clicking a thumbnail opens the image at full size.
//
//   entries          [{ item, score }]; a score of undefined shows no number
//   grid             a grid returned by an earlier call, to redraw it in place
//   highlightFirst   draw a border around the first thumbnail
//   bars             draw each score (from 0 to 1) as a bar under its number
//   onScore(item)    if given, called when the number under an image is clicked
//
// Returns the grid element.
export function gallery(output, entries, { grid, highlightFirst = false, bars = false, onScore } = {}) {
  if (!grid) {
    grid = document.createElement('div');
    grid.className = 'media is-flex is-flex-wrap-wrap is-justify-content-center';
    output.append(grid);
  }

  grid.replaceChildren(...entries.map(({ item, score }, position) => {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.innerHTML = `
      <figure class="image is-128x128 mx-3 my-4">
        <img class="search-img is-clickable" loading="lazy" alt="" />
        <figcaption class="figcaption-image has-text-success"></figcaption>
      </figure>`;

    const image = cell.querySelector('img');
    image.src = item.url;
    if (highlightFirst && position === 0) image.classList.add('active-image-embed');
    image.addEventListener('click', () => enlarge(item));

    const number = cell.querySelector('figcaption');
    if (score !== undefined) number.textContent = (100 * score).toFixed(2);
    if (bars && score !== undefined) {
      number.insertAdjacentHTML('beforeend',
        `<span class="score-bar"><span style="width: ${Math.min(100 * score, 100)}%"></span></span>`);
    }
    if (onScore) {
      number.classList.add('is-clickable');
      number.addEventListener('click', () => onScore(item));
    }
    return cell;
  }));
  return grid;
}

// results paired with their scores, highest score first
export const ranked = (results, scores) =>
  results
    .map(({ item }, index) => ({ item, score: scores[index] }))
    .sort((a, b) => b.score - a.score);

// The pixels of an image as an ImageData ({ data, width, height }, with
// four values per pixel: red, green, blue and opacity, each 0 to 255).
export async function imagePixels(url) {
  const image = new Image();
  image.src = url;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}
