// Where the site lives. Every address is built from the location of this
// file, so the site works from any folder on any server.

export const ROOT = new URL('../../', import.meta.url);

// full address of a file given its path from the top of the site
export const siteUrl = (path) => new URL(path, ROOT).href;

// address of a page from its id
export const pageUrl = (id) =>
  id === 'welcome' ? ROOT.href : siteUrl(`pages/${id}/`);

// id of the page being shown: 'classify' for .../pages/classify/
export const currentPageId = function () {
  const path = location.pathname.slice(ROOT.pathname.length);
  const match = path.match(/^pages\/([^/]+)/);
  return match ? match[1] : 'welcome';
};

// make text safe to place inside HTML
export const escapeHtml = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

export const fetchText = async function (path) {
  const response = await fetch(siteUrl(path));
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
  return response.text();
};

export const fetchJson = async function (path) {
  const response = await fetch(siteUrl(path));
  if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
  return response.json();
};
