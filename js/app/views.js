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
export const COLOURS = [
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

// A grid of thumbnails, each with a number under it, in the order given.
// Clicking a thumbnail opens the image at full size.
//
//   entries          [{ item, score }]; a score of undefined shows no number
//   grid             a grid returned by an earlier call, to redraw it in place
//   highlightFirst   draw a border around the first thumbnail
//   onScore(item)    if given, called when the number under an image is clicked
//
// Returns the grid element.
export function gallery(output, entries, { grid, highlightFirst = false, onScore } = {}) {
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
    image.addEventListener('click', () => {
      document.getElementById('modal-image-img').src = item.url;
      const caption = document.getElementById('modal-image-caption');
      if (item.caption) caption.innerHTML = item.caption;
      else caption.textContent = item.name;
      document.getElementById('modal-image').classList.add('is-active');
    });

    const number = cell.querySelector('figcaption');
    if (score !== undefined) number.textContent = (100 * score).toFixed(2);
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
