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
