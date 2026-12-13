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

// A file name that is safe inside an archive and unique among `taken` (a
// Set that is updated): 'img/a.jpg' with extension 'png' gives 'a.png'.
export const archiveName = function (name, extension, taken) {
  const base = name.split(/[\\/]/).pop().replace(/\.[a-z0-9]+$/i, '').replace(/[^\w.-]+/g, '-');
  let candidate = `${base}.${extension}`;
  for (let i = 2; taken.has(candidate); i++) candidate = `${base}-${i}.${extension}`;
  taken.add(candidate);
  return candidate;
};
