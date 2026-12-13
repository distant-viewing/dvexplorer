// Builds the parts of the page that every page shares: the top bar, the menu
// on the left and, for tool pages, the control panel, output area and dialogs.

import { SECTIONS } from '../tools.js';
import { siteUrl, pageUrl, escapeHtml } from './site.js';

const navbar = () => `
  <nav id="elemNavbarTop" class="navbar is-fixed-top has-text-white-ter">
    <div class="navbar-brand">
      <a class="navbar-item" href="${pageUrl('welcome')}">
        <img src="${siteUrl('icon/dvexplorer_owl.png')}" alt="" />&nbsp;Distant Viewing Explorer
      </a>
    </div>
  </nav>`;

const menu = (activeId) => `
  <div class="dv-vertical-menu">
    <aside class="menu p-3">
      ${SECTIONS.map((section) => `
        <p class="menu-label">
          <span><i class="fas ${section.icon} has-text-tertiary"></i></span>
          <strong class="has-text-tertiary"> ${escapeHtml(section.title)}</strong>
        </p>
        <ul class="menu-list">
          ${section.pages.map((page) => `
            <li><a href="${pageUrl(page.id)}"
              class="menu-link ${page.id === activeId ? 'is-active' : ''}"
              >${escapeHtml(page.label)}</a></li>`).join('')}
        </ul>`).join('')}
    </aside>
  </div>`;

const button = (id, icon, label, disabled) => `
  <button id="${id}" class="button is-small btn-custom" ${disabled ? 'disabled' : ''}>
    <span class="file-icon"><i class="fas ${icon}" aria-hidden="true"></i></span>
    <span>${label}</span>
  </button>`;

const toolPanel = (tool) => `
  <div id="annotation-info" class="dv-model-info p-5">
    <div class="content is-text">
      <h2 id="annotation-title">${escapeHtml(tool.label)}</h2>
      <div class="tags">
        <span class="tag is-warning is-hoverable is-rounded" id="modal-info-open">Learn More</span>
        ${tool.python ? `<a href="${tool.python}" target="_blank" rel="noopener noreferrer">
          <span class="tag is-link is-hoverable is-rounded"
            title="${tool.notebook ? 'Open a Python notebook for this page in Google Colab' : 'Python code for this page'}"
            >Python</span>
        </a>` : ''}
      </div>
      <div id="annotation-description"></div>
    </div>
    <div class="file is-small is-boxed buttons has-addons mb-3">
      ${button('annotation-example', 'fa-cloud-arrow-up', 'Load<br />Example', true)}
      ${tool.model ? button('annotation-load', 'fa-laptop-code', 'Load<br />Model', true) : ''}
      ${tool.upload === false ? '' : button('annotation-upload', 'fa-file-arrow-up', 'Upload<br />Files…', true)}
      ${button('annotation-download', 'fa-file-arrow-down', 'Download<br />Output', true)}
    </div>
    ${tool.note ? `<p class="notification is-info is-light p-3 mb-3">${escapeHtml(tool.note)}</p>` : ''}
    <p id="annotation-hint" class="notification is-warning is-light p-3 mb-3" hidden></p>
    <div id="annotation-options"></div>
    <div class="px-3 pt-1 pb-2 my-4 has-background-white-ter is-max-tablet">
      ${tool.model ? `
      <span class="is-code is-progress-label">Model load progress:<span id="model-device"></span></span>
      <progress class="progress is-success" id="file-progress-load" max="100" value="0"></progress>` : ''}
      <span class="is-code is-progress-label">${tool.model ? 'Model run' : 'Run'} progress:</span>
      <progress class="progress is-success" id="file-progress-run" max="100" value="0"></progress>
      <span class="is-progress-label p-5" id="time-label"></span>
    </div>
  </div>
  <div class="dv-model-output py-5" id="annotation-output"></div>`;

// a dialog with a coloured title bar; `color` is a Bulma colour name
const dialog = (id, color, title, body) => `
  <div class="modal" id="${id}">
    <div class="modal-background"></div>
    <div class="modal-content">
      <article class="message is-${color}">
        <div class="message-header">
          ${title}
          <button class="delete" aria-label="close"></button>
        </div>
        <div class="message-body">${body}</div>
      </article>
    </div>
  </div>`;

const fileButton = (inputId, labelId) => `
  <label class="file-label">
    <input class="file-input" id="${inputId}" type="file" />
    <span class="file-cta is-success">
      <span class="file-icon"><i class="fas fa-file-arrow-up"></i></span>
      <span class="file-label is-small" id="${labelId}"></span>
    </span>
  </label>`;

const dialogs = (tool) => `
  ${dialog('modal-example', 'success', '<p>Examples</p>',
    '<div id="example-body"></div>')}
  ${dialog('modal-info', 'warning',
    `<span id="span-more-info">${escapeHtml(tool.label)}</span>`,
    '<div class="content" id="modal-info-content"></div>')}
  ${dialog('modal-upload', 'success', '<p>Upload Files</p>', `
    <p id="upload-instructions" class="pb-3"></p>
    ${fileButton('file-input', 'annotation-upload-span')}
    <div class="control mx-7 my-3" id="url-container">
      <input id="url-input" type="text" class="input is-success"
        placeholder="URL to file (hit Enter when ready)" />
    </div>
    <div id="video-container">
      <p class="py-3">Or, upload a local video file and we will extract frames
        at the selected regular time interval and process each individual frame</p>
      <label id="video-upload-label" class="pb-3">Interval between frames (seconds) :
        <input type="number" id="video-frame-interval" min="0.1" step="any" value="5" />
      </label>
      <div class="py-3">${fileButton('file-video-input', 'annotation-video-upload-span')}</div>
    </div>`)}
  <div class="modal" id="modal-image">
    <div class="modal-background"></div>
    <div class="modal-content has-background-white-ter" id="modal-image-container">
      <button class="modal-close is-large" aria-label="close"></button>
      <img alt="" id="modal-image-img" />
      <span><strong id="modal-image-caption"></strong></span>
    </div>
  </div>`;

const closeDialogs = function () {
  for (const modal of document.querySelectorAll('.modal.is-active')) {
    modal.classList.remove('is-active');
  }
};

export const openDialog = (id) => document.getElementById(id).classList.add('is-active');

// Build the page for `page` (an entry of js/tools.js). Text pages get the
// menu and an empty content area; tool pages also get the panel and dialogs.
export function buildPage(page) {
  const inner = page.kind === 'tool'
    ? toolPanel(page)
    : `<div class="dv-welcome p-5 pb-6">
         <div class="content is-text" id="content-container"></div>
       </div>`;

  document.body.insertAdjacentHTML('beforeend', `
    ${navbar()}
    <div class="dv-container" id="dv-container">${menu(page.id)}${inner}</div>
    ${page.kind === 'tool' ? dialogs(page) : ''}`);

  // dialogs close from their background, their close button or the Escape key
  document.body.addEventListener('click', (event) => {
    if (event.target.matches('.modal-background, .modal .delete, .modal-close')) {
      closeDialogs();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeDialogs();
  });
}

export { closeDialogs };
