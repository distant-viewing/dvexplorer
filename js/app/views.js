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
