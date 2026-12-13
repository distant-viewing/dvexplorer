// Entry point for every page. Works out which page this is from its address,
// looks it up in js/tools.js and starts it.

import { findPage } from './tools.js';
import { currentPageId, fetchText, escapeHtml } from './app/site.js';

const page = findPage(currentPageId());

if (page === undefined) {
  document.body.textContent = 'This page does not exist.';
} else if (page.kind === 'tool') {
  const { startTool } = await import('./app/tool.js');
  startTool(page);
} else {
  const { buildPage } = await import('./app/layout.js');
  buildPage(page);
  const { toHtml } = await import('./app/markdown.js');
  const title = page.numbered === false ? '' : `<h2>${escapeHtml(page.label)}</h2>`;
  const text = await fetchText(`pages/${page.id}/text.md`);
  document.getElementById('content-container').innerHTML = title + toHtml(text);
}
