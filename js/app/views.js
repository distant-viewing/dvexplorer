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
