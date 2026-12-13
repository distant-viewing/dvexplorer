// Turns the Markdown of the pages' text.md files into HTML. It covers what
// those files use, listed in pages/README.md, rather than all of Markdown.

import { escapeHtml } from './site.js';

const EXTERNAL = /^[a-z]+:/i;   // a link that leaves the site

const link = function (text, url) {
  if (/^\s*(javascript|data|vbscript):/i.test(url)) return text;
  const outside = EXTERNAL.test(url) ? ' target="_blank" rel="noopener noreferrer"' : '';
  return `<a href="${url}"${outside}>${text}</a>`;
};

// Emphasis, code and links within a piece of text.
const inline = function (text) {
  // escaped characters and code are set aside so the rules below skip them
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;

  return escapeHtml(
    text
      .replace(/\\([^\sA-Za-z0-9])/g, (match, character) => keep(escapeHtml(character)))
      .replace(/`([^`]+)`/g, (match, code) => keep(`<code>${escapeHtml(code)}</code>`)),
  )
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (match, label, url) => link(label, url))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\\\n/g, '<br />\n')
    .replace(/\u0000(\d+)\u0000/g, (match, index) => kept[index]);
};

// One block: the lines between two blank lines.
const block = function (lines) {
  const first = lines[0];
  const text = lines.join('\n');

  const heading = /^(#{1,6}) +(.*)$/.exec(first);
  if (heading && lines.length === 1) {
    const level = heading[1].length;
    return `<h${level}>${inline(heading[2])}</h${level}>`;
  }
  if (first.startsWith('<')) return text;
  if (first.startsWith('>')) {
    return `<blockquote>${inline(text.replace(/^> ?/gm, ''))}</blockquote>`;
  }
  if (first.startsWith('- ')) {
    const items = text.slice(2).split(/\n- /);
    return `<ul>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul>`;
  }
  return `<p>${inline(text)}</p>`;
};

export function toHtml(markdown) {
  const html = [];
  let lines = [];     // the block being collected
  let code = null;    // the lines of a code block, while inside one

  const close = function () {
    if (lines.length > 0) html.push(block(lines));
    lines = [];
  };

  for (const line of markdown.replaceAll('\r', '').split('\n')) {
    if (code !== null) {
      if (line.startsWith('```')) {
        html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
        code = null;
      } else {
        code.push(line);
      }
    } else if (line.startsWith('```')) {
      close();
      code = [];
    } else if (line.trim() === '') {
      close();
    } else {
      if (/^#{1,6} /.test(line)) close();   // a heading needs no blank line before it
      lines.push(line);
    }
  }
  if (code !== null) html.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
  close();
  return html.join('\n');
}

// The part of a page's text that comes before its first heading.
export const introduction = (markdown) => markdown.split(/^#{1,6} /m)[0];
