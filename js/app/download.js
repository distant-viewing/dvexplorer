// Helpers for the Download Output button.

// rows: arrays of values, in the order of `columns`
export const toCsv = function (columns, rows) {
  const cell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  return [columns.join(','), ...rows.map((row) => row.map(cell).join(','))].join('\n');
};

// file: { name, type, content } where content is text or a Blob
export const saveFile = function ({ name, type, content }) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};

// files: [{ name, blob }]; returns the zip archive as a Blob
export const toZip = async function (files) {
  const { BlobReader, BlobWriter, ZipWriter } = await import('../extern/zip.min.js');
  const writer = new ZipWriter(new BlobWriter('application/zip'));
  for (const { name, blob } of files) {
    await writer.add(name, new BlobReader(blob));
  }
  return writer.close();
};

const clean = (text) => text.replace(/[^\w.-]+/g, '-');

// A file name that is safe inside an archive and unique among `taken` (a
// Set that is updated): 'img/a.jpg' with extension 'png' gives 'a.png',
// and with the suffix 'dog' as well, 'a_dog.png'.
export const archiveName = function (name, extension, taken, suffix = '') {
  let base = clean(name.split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i, ''));
  if (suffix !== '') base += `_${clean(suffix)}`;
  let candidate = `${base}.${extension}`;
  for (let i = 2; taken.has(candidate); i++) candidate = `${base}-${i}.${extension}`;
  taken.add(candidate);
  return candidate;
};

// A picture in shades of grey as a PNG file (a Blob). `data` has one value
// for each pixel, from 0 (black) to 255 (white).
export const greyPng = function ({ data, width, height }) {
  const pixels = new Uint8ClampedArray(4 * width * height);
  for (let i = 0; i < width * height; i++) {
    pixels[4 * i] = pixels[4 * i + 1] = pixels[4 * i + 2] = data[i];
    pixels[4 * i + 3] = 255;
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
};

// The download of the pages that outline parts of images: an archive with
// the table of results as data.csv and every outline as a PNG file, white
// inside and black outside, named after its image and its label.
//
//   columns, rows   the table, as for toCsv
//   masks           [{ image, label, mask }], mask as { data, width, height }
//                   with 0 for the pixels outside
export const masksArchive = async function (columns, rows, masks) {
  const taken = new Set();
  const files = [{ name: 'data.csv', blob: new Blob([toCsv(columns, rows)], { type: 'text/csv' }) }];
  for (const { image, label, mask } of masks) {
    files.push({
      name: archiveName(image, 'png', taken, label),
      blob: await greyPng({ ...mask, data: mask.data.map((value) => (value === 0 ? 0 : 255)) }),
    });
  }
  return { name: 'data.zip', type: 'application/zip', content: await toZip(files) };
};
