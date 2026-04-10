import { getCurrentPosRot, toggleCollision, toggleFog, toggleLighting, toggleMoveMode } from './load.js';
import { uploadWorld } from './upload.js';
import { fetchUserState } from './script.js';
import { getAuthUrl, authFetch, apiUrl } from './auth.js';

let isUploaded = false;
let uiVisibility = true;

const uiState = {
  initialized: false,
  listenersBound: false,
  shell: null,
  leftPanelBody: null,
  leftPanelFooter: null,
  rightPanelBody: null,
  sections: {
    title: null,
    navigation: null,
    tutorial: null,
    scenes: null
  },
  commentsModel: null,
  sceneSerial: null,
  attachScene: false,
  moveMode: 'fly',
  lightMode: 'normal',
  collisionEnabled: true,
  fogEnabled: true,
  autoHideUI: true,
  sceneRefreshBound: false,
  leftExitButton: null,
  mobileJoystick: null,
  mobileAction: null
};

function injectPanelStyles() {
  if (document.getElementById('sw-panel-styles')) return;

  const style = document.createElement('style');
  style.id = 'sw-panel-styles';
  style.textContent = `
    #sw-ui-shell {
      position: fixed;
      inset: 0;
      z-index: 50;
      pointer-events: none;
      display: flex;
      justify-content: space-between;
      align-items: stretch;
      padding: 20px;
      box-sizing: border-box;
      gap: 20px;
      font-family: "Avenir Next", "Segoe UI", sans-serif;
    }

    #sw-ui-shell.ui-hidden {
      opacity: 0;
      transform: translateY(8px);
      transition: opacity 180ms ease, transform 180ms ease;
    }

    #sw-ui-shell.ui-visible {
      opacity: 1;
      transform: translateY(0);
      transition: opacity 180ms ease, transform 180ms ease;
    }

    .sw-side-panel {
      width: min(360px, 32vw);
      min-width: 280px;
      max-height: calc(100vh - 40px);
      background: linear-gradient(180deg, rgba(9, 18, 31, 0.62), rgba(8, 18, 31, 0.52));
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 18px;
      color: #eef5ff;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.26);
      backdrop-filter: blur(9px);
      pointer-events: auto;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .sw-side-panel.right {
      background: linear-gradient(180deg, rgba(16, 24, 38, 0.62), rgba(12, 18, 30, 0.5));
    }

    .sw-panel-head {
      padding: 12px 14px;
      border-bottom: 1px solid rgba(255, 255, 255, 0.14);
      background: rgba(255, 255, 255, 0.04);
    }

    .sw-panel-title {
      font-size: 12px;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: rgba(230, 242, 255, 0.86);
    }

    .sw-panel-body {
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      overflow-y: auto;
      min-height: 0;
      flex: 1;
    }

    .sw-panel-footer {
      padding: 10px 14px 12px;
      border-top: none;
      background: transparent;
    }

    .sw-panel-footer:empty {
      display: none;
    }

    .sw-section {
      border: 1px solid rgba(255, 255, 255, 0.15);
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.06);
      overflow: hidden;
    }

    .sw-section.sw-section-plain {
      border: none;
      background: transparent;
      border-radius: 0;
      flex: 1;
      display: flex;
      min-height: 0;
    }

    .sw-section.sw-section-plain .sw-section-content {
      padding: 0;
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
    }

    .sw-section-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      font-size: 13px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: rgba(230, 242, 255, 0.95);
      background: rgba(0, 0, 0, 0.18);
    }

    .sw-section-title {
      font-weight: 600;
    }

    .sw-collapse-btn {
      border: none;
      background: transparent;
      color: rgba(227, 239, 255, 0.58);
      width: 24px;
      height: 24px;
      border-radius: 6px;
      font-size: 13px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: color 0.15s ease, background 0.15s ease;
    }

    .sw-collapse-btn:hover {
      color: rgba(227, 239, 255, 0.88);
      background: rgba(255, 255, 255, 0.08);
    }

    .sw-section-content {
      padding: 12px;
      display: grid;
      gap: 10px;
    }

    .sw-section.collapsed .sw-section-content {
      display: none;
    }

    .sw-toggle {
      position: relative;
      width: 42px;
      height: 22px;
      display: inline-block;
    }

    .sw-toggle input {
      opacity: 0;
      width: 0;
      height: 0;
    }

    .sw-toggle-slider {
      position: absolute;
      inset: 0;
      cursor: pointer;
      background-color: rgba(160, 174, 196, 0.45);
      border-radius: 999px;
      transition: all 0.2s ease;
    }

    .sw-toggle-slider:before {
      content: "";
      position: absolute;
      width: 18px;
      height: 18px;
      left: 2px;
      top: 2px;
      border-radius: 50%;
      background: #ffffff;
      transition: all 0.2s ease;
    }

    .sw-toggle input:checked + .sw-toggle-slider {
      background-color: #4aa9ff;
    }

    .sw-toggle input:checked + .sw-toggle-slider:before {
      transform: translateX(20px);
    }

    .sw-title {
      font-size: 22px;
      font-weight: 650;
      line-height: 1.15;
      margin: 0;
    }

    .sw-subline {
      font-size: 13px;
      color: rgba(222, 236, 255, 0.85);
    }

    .sw-meta-grid {
      display: grid;
      gap: 6px;
      font-size: 13px;
    }

    .sw-meta-grid strong {
      color: #a9d5ff;
      margin-right: 5px;
    }

    .sw-nav-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.05);
      font-size: 13px;
    }

    .sw-toggle-btn {
      border: 1px solid rgba(255, 255, 255, 0.26);
      background: rgba(56, 138, 224, 0.24);
      color: #eaf5ff;
      font-size: 12px;
      font-weight: 600;
      border-radius: 8px;
      padding: 6px 10px;
      cursor: pointer;
    }

    .sw-toggle-btn:hover {
      background: rgba(74, 169, 255, 0.34);
    }

    .sw-helper-list {
      margin: 0;
      padding-left: 18px;
      font-size: 12px;
      color: rgba(223, 237, 255, 0.85);
      display: grid;
      gap: 4px;
    }

    .sw-tutorial-image {
      width: 100%;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.14);
    }

    .sw-comment-input-row {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 8px;
      align-items: center;
    }

    .sw-input {
      width: 100%;
      box-sizing: border-box;
      padding: 9px 10px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(3, 8, 16, 0.5);
      color: #eef5ff;
      font-size: 13px;
      outline: none;
    }

    .sw-input:focus {
      border-color: #61b4ff;
      box-shadow: 0 0 0 2px rgba(97, 180, 255, 0.2);
    }

    .sw-button {
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(255, 255, 255, 0.08);
      color: #edf6ff;
      border-radius: 10px;
      padding: 9px 12px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.2s ease;
    }

    .sw-button:hover {
      background: rgba(97, 180, 255, 0.23);
      border-color: rgba(153, 211, 255, 0.65);
    }

    .sw-button.primary {
      background: rgba(64, 153, 235, 0.45);
    }

    .sw-button.warn {
      background: rgba(217, 62, 62, 0.45);
      border-color: rgba(255, 132, 132, 0.55);
    }

    .sw-button-group {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .sw-empty {
      font-size: 12px;
      color: rgba(208, 227, 248, 0.85);
      padding: 8px 0;
    }

    .sw-scenes-feed {
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex: 0 1 auto;
      min-height: 0;
      overflow-y: auto;
      padding-right: 4px;
    }

    .sw-origin-card,
    .sw-scene-row {
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(255, 255, 255, 0.06);
      padding: 8px 10px;
      display: grid;
      gap: 6px;
    }

    .sw-scene-row {
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 10px;
    }

    .sw-scene-text {
      min-width: 0;
    }

    .sw-scene-meta {
      font-size: 11px;
      color: rgba(206, 229, 255, 0.82);
      margin-bottom: 4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sw-scene-content {
      font-size: 13px;
      line-height: 1.35;
      color: rgba(236, 245, 255, 0.95);
      word-break: break-word;
    }

    .sw-scene-side {
      display: grid;
      gap: 4px;
      justify-items: end;
    }

    .sw-scene-teleport {
      display: inline-flex;
      align-items: center;
      justify-content: flex-start;
      gap: 6px;
      text-align: left;
      font-size: 12px;
      padding: 7px 9px;
      border-radius: 8px;
      border: 1px solid rgba(162, 212, 255, 0.45);
      background: rgba(84, 163, 240, 0.2);
      color: rgba(232, 246, 255, 0.96);
      cursor: pointer;
      white-space: nowrap;
      width: fit-content;
      max-width: 168px;
    }

    .sw-scene-teleport:hover {
      background: rgba(84, 163, 240, 0.32);
    }

    .sw-scene-glyph {
      position: relative;
      width: 12px;
      height: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex: 0 0 auto;
    }

    .sw-scene-glyph::before,
    .sw-scene-glyph::after {
      content: "";
      position: absolute;
      background: rgba(220, 240, 255, 0.95);
      border-radius: 999px;
    }

    .sw-scene-glyph::before {
      width: 10px;
      height: 1.5px;
      left: 1px;
      top: 5.25px;
    }

    .sw-scene-glyph::after {
      width: 1.5px;
      height: 10px;
      left: 5.25px;
      top: 1px;
    }

    .sw-scene-glyph-dot {
      width: 3px;
      height: 3px;
      border-radius: 999px;
      background: rgba(235, 247, 255, 1);
      position: relative;
      z-index: 1;
    }

    .sw-scene-label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sw-scene-no-coord {
      font-size: 11px;
      color: rgba(203, 220, 240, 0.62);
    }

    .sw-exit-row {
      display: flex;
      justify-content: flex-end;
      margin-top: 4px;
    }

    .sw-scenes-content {
      display: flex;
      flex-direction: column;
      min-height: 0;
      flex: 1;
    }

    .sw-comment-compose {
      display: grid;
      gap: 8px;
      margin-top: 0;
      padding-top: 8px;
      border-top: 1px solid rgba(255, 255, 255, 0.1);
    }

    .sw-comment-spacer {
      flex: 1 1 auto;
      min-height: 8px;
    }

    .sw-comment-attach {
      display: flex;
      align-items: center;
      justify-content: flex-start;
      gap: 8px;
      font-size: 12px;
      color: rgba(226, 240, 255, 0.85);
    }

    .sw-toggle.sw-mini-toggle {
      width: 34px;
      height: 18px;
    }

    .sw-toggle.sw-mini-toggle .sw-toggle-slider:before {
      width: 14px;
      height: 14px;
      left: 2px;
      top: 2px;
    }

    .sw-toggle.sw-mini-toggle input:checked + .sw-toggle-slider:before {
      transform: translateX(16px);
    }

    .sw-left-exit {
      display: flex;
      justify-content: flex-start;
    }

    @media (max-width: 980px) {
      #sw-ui-shell {
        gap: 10px;
        padding: 10px;
      }

      .sw-side-panel {
        width: min(360px, 46vw);
        min-width: 220px;
        border-radius: 12px;
      }
    }

    @media (max-width: 760px) {
      #sw-ui-shell {
        display: none;
      }
    }
  `;

  document.head.appendChild(style);
}

function stopPanelPropagation(element) {
  element.addEventListener('mousedown', (e) => e.stopPropagation());
  element.addEventListener('click', (e) => e.stopPropagation());
}

function setUIVisible(visible) {
  uiVisibility = visible;
  if (!uiState.shell) return;
  uiState.shell.classList.toggle('ui-visible', visible);
  uiState.shell.classList.toggle('ui-hidden', !visible);
}

function exitImmersiveMode() {
  if (document.pointerLockElement) {
    document.exitPointerLock();
  }
  setUIVisible(true);
}

function bindGlobalUiListeners() {
  if (uiState.listenersBound) return;
  uiState.listenersBound = true;

  document.addEventListener('pointerlockchange', () => {
    const isLocked = document.pointerLockElement !== null;
    if (!uiState.autoHideUI) {
      setUIVisible(true);
      return;
    }
    setUIVisible(!isLocked);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      exitImmersiveMode();
    }
  });
}

function createPanel(side, title) {
  const panel = document.createElement('aside');
  panel.className = `sw-side-panel ${side}`;

  const header = document.createElement('div');
  header.className = 'sw-panel-head';
  header.innerHTML = `<div class="sw-panel-title">${title}</div>`;

  const body = document.createElement('div');
  body.className = 'sw-panel-body';

  const footer = document.createElement('div');
  footer.className = 'sw-panel-footer';

  panel.appendChild(header);
  panel.appendChild(body);
  panel.appendChild(footer);
  stopPanelPropagation(panel);

  return { panel, body, footer };
}

function ensureShell() {
  injectPanelStyles();
  bindGlobalUiListeners();

  if (uiState.initialized && uiState.shell?.isConnected) {
    return;
  }

  const container = document.getElementById('container') || document.body;

  const shell = document.createElement('div');
  shell.id = 'sw-ui-shell';
  shell.className = 'ui-visible';

  const left = createPanel('left', 'Explore');
  const right = createPanel('right', 'Scenes');

  shell.appendChild(left.panel);
  shell.appendChild(right.panel);
  container.appendChild(shell);

  uiState.shell = shell;
  uiState.leftPanelBody = left.body;
  uiState.leftPanelFooter = left.footer;
  uiState.rightPanelBody = right.body;
  uiState.initialized = true;
  setUIVisible(!document.pointerLockElement);
}

function createToggleControl(initial, onChange) {
  const wrapper = document.createElement('label');
  wrapper.className = 'sw-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = initial;
  const slider = document.createElement('span');
  slider.className = 'sw-toggle-slider';
  wrapper.appendChild(input);
  wrapper.appendChild(slider);
  input.addEventListener('change', () => onChange(input.checked));
  return wrapper;
}

function createMiniToggleControl(initial, onChange) {
  const wrapper = document.createElement('label');
  wrapper.className = 'sw-toggle sw-mini-toggle';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = initial;
  const slider = document.createElement('span');
  slider.className = 'sw-toggle-slider';
  wrapper.appendChild(input);
  wrapper.appendChild(slider);
  input.addEventListener('change', () => onChange(input.checked));
  return { wrapper, input };
}

function ensureSection(key, side, title, mode = 'toggle', defaultOpen = true) {
  ensureShell();
  const existing = uiState.sections[key];
  if (existing && existing.el.isConnected) return existing;

  const host = side === 'left' ? uiState.leftPanelBody : uiState.rightPanelBody;
  const section = document.createElement('section');
  section.className = 'sw-section';

  if (mode === 'plain') {
    section.classList.add('sw-section-plain');
  } else {
    const header = document.createElement('div');
    header.className = 'sw-section-header';

    const titleEl = document.createElement('span');
    titleEl.className = 'sw-section-title';
    titleEl.textContent = title;
    header.appendChild(titleEl);

    if (mode === 'toggle') {
      const collapseBtn = document.createElement('button');
      collapseBtn.type = 'button';
      collapseBtn.className = 'sw-collapse-btn';
      collapseBtn.textContent = defaultOpen ? '▾' : '▸';
      collapseBtn.addEventListener('click', () => {
        const collapsed = !section.classList.contains('collapsed');
        section.classList.toggle('collapsed', collapsed);
        collapseBtn.textContent = collapsed ? '▸' : '▾';
      });
      header.appendChild(collapseBtn);
      section.classList.toggle('collapsed', !defaultOpen);
    }

    section.appendChild(header);
  }

  const content = document.createElement('div');
  content.className = 'sw-section-content';

  section.appendChild(content);
  host.appendChild(section);

  const ref = { el: section, content };
  uiState.sections[key] = ref;
  return ref;
}

function ensureLeftExitButton() {
  ensureShell();
  if (!uiState.leftPanelFooter) return null;
  if (uiState.leftExitButton?.isConnected) return uiState.leftExitButton;

  const wrap = document.createElement('div');
  wrap.className = 'sw-left-exit';

  const button = document.createElement('button');
  button.className = 'sw-button warn';
  button.textContent = 'Exit';
  button.addEventListener('click', () => {
    window.location.href = '/';
  });

  wrap.appendChild(button);
  uiState.leftPanelFooter.innerHTML = '';
  uiState.leftPanelFooter.appendChild(wrap);
  uiState.leftExitButton = button;
  return button;
}

function replaceSectionContent(sectionRef, nodes) {
  sectionRef.content.innerHTML = '';
  if (!nodes) return;
  if (Array.isArray(nodes)) {
    nodes.forEach((node) => {
      if (typeof node === 'string') {
        const wrapper = document.createElement('div');
        wrapper.innerHTML = node;
        sectionRef.content.appendChild(wrapper);
      } else {
        sectionRef.content.appendChild(node);
      }
    });
    return;
  }
  if (typeof nodes === 'string') {
    sectionRef.content.innerHTML = nodes;
    return;
  }
  sectionRef.content.appendChild(nodes);
}

export function showLoadingGear() {
  const existing = document.getElementById('loadingGear');
  if (existing) return;

  const gear = document.createElement('div');
  gear.id = 'loadingGear';
  gear.style.width = '50px';
  gear.style.height = '50px';
  gear.style.border = '5px solid #ccc';
  gear.style.borderTop = '5px solid #333';
  gear.style.borderRadius = '50%';
  gear.style.animation = 'spin 1s linear infinite';
  gear.style.position = 'fixed';
  gear.style.top = '50%';
  gear.style.left = '50%';
  gear.style.transform = 'translate(-50%, -50%)';
  gear.style.zIndex = '120';

  const progressText = document.createElement('div');
  progressText.id = 'loadingProgress';
  progressText.style.position = 'fixed';
  progressText.style.top = 'calc(50% + 60px)';
  progressText.style.left = '50%';
  progressText.style.transform = 'translateX(-50%)';
  progressText.style.color = '#f0f6ff';
  progressText.style.fontSize = '14px';
  progressText.style.fontWeight = '700';
  progressText.style.zIndex = '120';
  progressText.textContent = '0%';

  document.body.appendChild(gear);
  document.body.appendChild(progressText);
}

export function hideLoadingGear() {
  const gear = document.getElementById('loadingGear');
  const progressText = document.getElementById('loadingProgress');
  const hint = document.getElementById('pointer-hint');

  if (gear) gear.remove();
  if (progressText) progressText.remove();
  if (hint) hint.classList.add('visible');
}

export function updateLoadingGear(progression) {
  const progressText = document.getElementById('loadingProgress');
  if (!progressText) return;
  const displayProgress = Math.round(Math.min(Math.max(progression, 0), 100));
  progressText.textContent = `${displayProgress}%`;
}

export function isMobileDevice() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints && navigator.maxTouchPoints > 2);
}

export function createConfigUI(modelObject, editMode = false, authorUID = '', blobUrl = '') {
  const titleSection = ensureSection('title', 'left', 'About', 'toggle', true);

  if (modelObject?.serial !== undefined && modelObject?.serial !== null) {
    uiState.sceneSerial = String(modelObject.serial);
  }

  if (editMode) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <h3 class="sw-title" style="font-size:20px;">Edit Model Details</h3>
      <input class="sw-input" id="sw-model-name" placeholder="${(modelObject.model_name || 'Untitled').replace(/\.[^/.]+$/, '')}" />
      <input class="sw-input" id="sw-author-name" placeholder="${modelObject.author_name || 'Anonymous'}" />
      <input class="sw-input" id="sw-keywords" placeholder="Original,Creative" />
      <div class="sw-button-group">
        <button class="sw-button primary" id="sw-upload">Upload</button>
        <button class="sw-button" id="sw-cancel">Cancel</button>
      </div>
    `;

    replaceSectionContent(titleSection, wrapper);

    const uploadButton = wrapper.querySelector('#sw-upload');
    const cancelButton = wrapper.querySelector('#sw-cancel');

    cancelButton.addEventListener('click', () => {
      window.location.href = '/';
    });

    uploadButton.addEventListener('click', () => {
      if (isUploaded) {
        uploadButton.textContent = 'Uploaded!';
        return;
      }

      const modelNameInput = wrapper.querySelector('#sw-model-name');
      const authorNameInput = wrapper.querySelector('#sw-author-name');
      const keywordsInput = wrapper.querySelector('#sw-keywords');

      const formData = {
        modelName: modelNameInput.value || modelNameInput.placeholder || 'Untitled',
        authorName: authorNameInput.value || authorNameInput.placeholder || 'Anonymous',
        keywords: keywordsInput.value || keywordsInput.placeholder || 'none'
      };

      isUploaded = true;
      uploadButton.disabled = true;
      uploadButton.textContent = 'Uploading...';

      uploadWorld(authorUID, formData, blobUrl)
        .then(() => {
          uploadButton.textContent = 'Uploaded!';
        })
        .catch((error) => {
          console.error('Upload failed:', error);
          isUploaded = false;
          uploadButton.disabled = false;
          uploadButton.textContent = 'Upload Failed';
        });
    });

    return titleSection.el;
  }

  let keywords = '';
  try {
    keywords = Array.isArray(modelObject.keywords)
      ? modelObject.keywords.join(', ')
      : JSON.parse(String(modelObject.keywords || '[]').replace(/'/g, '"')).join(', ');
  } catch {
    keywords = String(modelObject.keywords || '');
  }

  const wrapper = document.createElement('div');
  wrapper.innerHTML = `
    <h2 class="sw-title">${modelObject.model_name || 'Untitled'}</h2>
    <div class="sw-subline">Explore spatial stories in first person.</div>
    <div class="sw-meta-grid">
      <div><strong>Author</strong>${modelObject.author_name || 'Anonymous'}</div>
      <div><strong>Upload</strong>${modelObject.upload_date || 'yyyy.mm.dd'}</div>
      <div><strong>Keywords</strong>${keywords || 'none'}</div>
      <div><strong>Likes</strong>${modelObject.likes || 0}</div>
      ${modelObject.serial !== undefined ? `<div><strong>No.</strong>${modelObject.serial}</div>` : ''}
    </div>
  `;
  replaceSectionContent(titleSection, wrapper);

  return titleSection.el;
}

export function updateMyWorldsButton(isAuthenticated, userInfo) {
  const myWorldsButton = document.getElementById('myWorldsButton');
  if (!myWorldsButton) return;

  if (isAuthenticated) {
    myWorldsButton.textContent = userInfo.nickname || 'My Worlds';
    myWorldsButton.href = '/profile';
  } else {
    myWorldsButton.textContent = 'Sign In / Sign Up';
    myWorldsButton.href = getAuthUrl();
  }
}

export const dynamicMargin = () => window.innerHeight / -5;

export function createShortcutsUI() {
  const navSection = ensureSection('navigation', 'left', 'Navigation', 'toggle', true);

  const modeStatus = document.createElement('div');
  modeStatus.className = 'sw-nav-row';
  modeStatus.innerHTML = `<span>Move Mode</span><button class="sw-toggle-btn" id="sw-move-mode">${uiState.moveMode.toUpperCase()}</button>`;

  const lightStatus = document.createElement('div');
  lightStatus.className = 'sw-nav-row';
  lightStatus.innerHTML = `<span>Lighting</span><button class="sw-toggle-btn" id="sw-light-mode">${uiState.lightMode.toUpperCase()}</button>`;

  const collisionStatus = document.createElement('div');
  collisionStatus.className = 'sw-nav-row';
  collisionStatus.innerHTML = `<span>Collision</span><button class="sw-toggle-btn" id="sw-collision">${uiState.collisionEnabled ? 'ON' : 'OFF'}</button>`;

  const fogStatus = document.createElement('div');
  fogStatus.className = 'sw-nav-row';
  fogStatus.innerHTML = `<span>Fog</span><button class="sw-toggle-btn" id="sw-fog">${uiState.fogEnabled ? 'ON' : 'OFF'}</button>`;

  const autoHideRow = document.createElement('div');
  autoHideRow.className = 'sw-nav-row';
  autoHideRow.innerHTML = `<span>Hide UI on Canvas Click</span>`;
  autoHideRow.appendChild(createToggleControl(uiState.autoHideUI, (checked) => {
    uiState.autoHideUI = checked;
    if (!checked) {
      setUIVisible(true);
    } else {
      setUIVisible(!document.pointerLockElement);
    }
  }));

  const helper = document.createElement('ul');
  helper.className = 'sw-helper-list';
  helper.innerHTML = `
    <li><code>W A S D</code> move, <code>Mouse</code> look</li>
    <li><code>Space</code> jump, <code>Q / E</code> forward-back in space mode</li>
    <li><code>ESC</code> exits pointer lock and shows panels</li>
  `;

  replaceSectionContent(navSection, [modeStatus, lightStatus, collisionStatus, fogStatus, autoHideRow, helper]);

  modeStatus.querySelector('#sw-move-mode').addEventListener('click', () => {
    const next = toggleMoveMode();
    uiState.moveMode = String(next || uiState.moveMode).toLowerCase();
    modeStatus.querySelector('#sw-move-mode').textContent = uiState.moveMode.toUpperCase();
  });

  lightStatus.querySelector('#sw-light-mode').addEventListener('click', () => {
    const next = toggleLighting();
    uiState.lightMode = String(next || uiState.lightMode).toLowerCase();
    lightStatus.querySelector('#sw-light-mode').textContent = uiState.lightMode.toUpperCase();
  });

  collisionStatus.querySelector('#sw-collision').addEventListener('click', () => {
    const enabled = toggleCollision();
    uiState.collisionEnabled = Boolean(enabled);
    collisionStatus.querySelector('#sw-collision').textContent = uiState.collisionEnabled ? 'ON' : 'OFF';
  });

  fogStatus.querySelector('#sw-fog').addEventListener('click', () => {
    const enabled = toggleFog();
    uiState.fogEnabled = Boolean(enabled);
    fogStatus.querySelector('#sw-fog').textContent = uiState.fogEnabled ? 'ON' : 'OFF';
  });

  return navSection.el;
}

export function showMessage(text) {
  const container = document.querySelector('.notification-container') || document.body;
  const hint = document.createElement('div');
  hint.className = 'pointer-hint';
  hint.textContent = text;
  container.appendChild(hint);

  setTimeout(() => hint.classList.add('visible'), 10);
  setTimeout(() => {
    hint.classList.remove('visible');
    setTimeout(() => hint.remove(), 300);
  }, 3060);
}

export function checkUIExistence() {
  ensureShell();
  console.group('UI Elements Status:');
  console.log('Left Panel:', uiState.leftPanelBody ? '✅ Present' : '❌ Missing');
  console.log('Right Panel:', uiState.rightPanelBody ? '✅ Present' : '❌ Missing');
  console.log('Sections:', Object.keys(uiState.sections).filter((key) => uiState.sections[key]).join(', '));
  console.groupEnd();
}

function parseNumericArray(input, fallback = []) {
  if (Array.isArray(input)) {
    return input.map((v) => Number(v)).filter((v) => Number.isFinite(v));
  }

  if (typeof input !== 'string' || !input.trim()) {
    return [...fallback];
  }

  try {
    let parsed = JSON.parse(input);
    if (typeof parsed === 'string') {
      parsed = JSON.parse(parsed);
    }
    if (!Array.isArray(parsed)) return [...fallback];
    return parsed.map((v) => Number(v)).filter((v) => Number.isFinite(v));
  } catch {
    return [...fallback];
  }
}

function getOriginPose(modelObject) {
  const parsed = parseNumericArray(modelObject?.configuration, [0, 1, 0, 0, 0, 0]);
  if (parsed.length >= 6) {
    return { position: parsed.slice(0, 3), rotation: parsed.slice(3, 6) };
  }
  return { position: [0, 1, 0], rotation: [0, 0, 0] };
}

function normalizeScenePose(sceneLike) {
  const position = parseNumericArray(sceneLike?.position, [0, 1, 0]);
  const rotation = parseNumericArray(sceneLike?.rotation, [0, 0, 0]);
  if (position.length < 3 || rotation.length < 3) return null;
  return { position: position.slice(0, 3), rotation: rotation.slice(0, 3) };
}

function poseFromComment(comment, sceneById) {
  const linkedScene = comment?.associatedSceneId ? sceneById.get(String(comment.associatedSceneId)) : null;
  if (linkedScene) {
    return normalizeScenePose(linkedScene);
  }

  const positionArray = parseNumericArray(comment?.positionArray, []);
  if (positionArray.length >= 6) {
    return {
      position: positionArray.slice(0, 3),
      rotation: positionArray.slice(3, 6)
    };
  }
  return null;
}

function sceneLabelByUserName(name, fallback = 'Scene') {
  const clean = String(name || '').trim();
  if (!clean) return fallback;
  return `${clean}’s Scene`;
}

function createTeleportButton(pose, label = 'Scene') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'sw-scene-teleport';
  button.innerHTML = `<span class="sw-scene-glyph" aria-hidden="true"><span class="sw-scene-glyph-dot"></span></span><span class="sw-scene-label">${label}</span>`;
  button.title = label;
  button.addEventListener('click', () => {
    if (!pose) return;
    document.dispatchEvent(new CustomEvent('teleportToScene', {
      detail: {
        position: pose.position,
        rotation: pose.rotation
      }
    }));
  });
  return button;
}

async function renderUnifiedScenes(sectionContent, modelObject, providedScenes = []) {
  const serial = modelObject?.serial ?? uiState.sceneSerial;
  const hasSerial = serial !== null && serial !== undefined && serial !== 'missingSerial';

  let comments = [];
  let scenes = providedScenes;

  if (hasSerial) {
    const [commentsResponse, scenesResponse] = await Promise.all([
      fetch(apiUrl(`/api/comments?serial=${encodeURIComponent(serial)}`)),
      scenes.length ? Promise.resolve(null) : fetch(apiUrl(`/api/scenes?serial=${encodeURIComponent(serial)}`))
    ]);

    if (commentsResponse.ok) {
      comments = await commentsResponse.json();
    }

    if (!scenes.length && scenesResponse?.ok) {
      scenes = await scenesResponse.json();
    }
  }

  const sceneById = new Map();
  scenes.forEach((scene) => {
    if (scene?.sceneId !== undefined && scene?.sceneId !== null) {
      sceneById.set(String(scene.sceneId), scene);
    }
  });

  const originPose = getOriginPose(modelObject || {});
  const feed = document.createElement('div');
  feed.className = 'sw-scenes-feed';

  const originCard = document.createElement('div');
  originCard.className = 'sw-origin-card';
  originCard.appendChild(createTeleportButton(originPose, 'Origin'));
  feed.appendChild(originCard);

  if (!comments.length) {
    const guideRow = document.createElement('div');
    guideRow.className = 'sw-scene-row';

    const textWrap = document.createElement('div');
    textWrap.className = 'sw-scene-text';
    textWrap.innerHTML = `
      <div class="sw-scene-meta">Guide Comment</div>
      <div class="sw-scene-content">Add your comment with scene ON, so everyone else can see where you are!</div>
    `;

    const side = document.createElement('div');
    side.className = 'sw-scene-side';
    side.appendChild(createTeleportButton(originPose, 'J.Y’s Scene'));

    guideRow.appendChild(textWrap);
    guideRow.appendChild(side);
    feed.appendChild(guideRow);
  } else {
    comments.forEach((comment) => {
      const row = document.createElement('div');
      row.className = 'sw-scene-row';

      const textWrap = document.createElement('div');
      textWrap.className = 'sw-scene-text';
      const created = comment?.createdAt ? new Date(comment.createdAt).toLocaleString() : '';
      textWrap.innerHTML = `
        <div class="sw-scene-meta">${comment.username || 'Anonymous'}${created ? ` · ${created}` : ''}</div>
        <div class="sw-scene-content">${comment.content || ''}</div>
      `;

      const side = document.createElement('div');
      side.className = 'sw-scene-side';
      const pose = poseFromComment(comment, sceneById);
      if (pose) {
        side.appendChild(createTeleportButton(pose, sceneLabelByUserName(comment.username, 'Scene')));
      } else {
        const none = document.createElement('div');
        none.className = 'sw-scene-no-coord';
        none.textContent = 'No Scene';
        side.appendChild(none);
      }

      row.appendChild(textWrap);
      row.appendChild(side);
      feed.appendChild(row);
    });
  }

  const input = document.createElement('input');
  input.className = 'sw-input';
  input.id = 'sw-comment-box';
  input.placeholder = hasSerial ? 'Add a comment...' : 'Upload first to enable comments';
  input.disabled = !hasSerial;

  input.addEventListener('keydown', (e) => e.stopPropagation());
  input.addEventListener('keyup', (e) => e.stopPropagation());
  input.addEventListener('focus', () => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
      setUIVisible(true);
    }
  });

  const attachControl = createMiniToggleControl(uiState.attachScene, (checked) => {
    uiState.attachScene = checked;
  });
  attachControl.input.disabled = !hasSerial;

  const sendButton = document.createElement('button');
  sendButton.className = 'sw-button primary';
  sendButton.textContent = 'Send';
  sendButton.disabled = !hasSerial;

  const inputRow = document.createElement('div');
  inputRow.className = 'sw-comment-input-row';
  inputRow.appendChild(input);
  inputRow.appendChild(sendButton);

  const attachRow = document.createElement('div');
  attachRow.className = 'sw-comment-attach';
  attachRow.innerHTML = '<span>Attach Scene</span>';
  attachRow.appendChild(attachControl.wrapper);

  const compose = document.createElement('div');
  compose.className = 'sw-comment-compose';
  compose.appendChild(inputRow);
  compose.appendChild(attachRow);

  const spacer = document.createElement('div');
  spacer.className = 'sw-comment-spacer';

  sendButton.addEventListener('click', async () => {
    const commentText = input.value.trim();
    if (!commentText || !hasSerial) return;

    try {
      const { isAuthenticated, userInfo } = await fetchUserState();
      if (!isAuthenticated) {
        showMessage('Please sign in to comment');
        return;
      }

      const positionArray = getCurrentPosRot();
      const postResponse = await authFetch(apiUrl('/api/comments'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serial,
          content: commentText,
          positionArray: JSON.stringify(positionArray),
          attachScene: uiState.attachScene,
          parentId: null,
          userId: userInfo.sub,
          userName: userInfo.nickname || 'Anonymous'
        })
      });

      if (!postResponse.ok) {
        const errorBody = await postResponse.json().catch(() => ({}));
        throw new Error(errorBody.error || 'Failed to post comment');
      }

      input.value = '';
      uiState.attachScene = false;
      attachControl.input.checked = false;
      showMessage('Comment posted successfully');
      document.dispatchEvent(new CustomEvent('sceneDataChanged'));
      createScenesUI();
    } catch (error) {
      console.error('Error posting comment:', error);
      showMessage(error.message || 'Failed to post comment');
    }
  });

  sectionContent.innerHTML = '';
  sectionContent.classList.add('sw-scenes-content');
  sectionContent.appendChild(feed);
  sectionContent.appendChild(spacer);
  sectionContent.appendChild(compose);
}

export function createCommentUI(modelObject) {
  if (modelObject) {
    uiState.commentsModel = modelObject;
    if (modelObject?.serial !== undefined && modelObject?.serial !== null) {
      uiState.sceneSerial = String(modelObject.serial);
    }
  }
  return createScenesUI();
}

export class Scene {
  constructor(data = [0, 1, 0, 0, 0, 0], name = 'Original Scene') {
    this.position = data.slice(0, 3);
    this.rotation = data.slice(3, 6);
    this.name = name;
  }

  export() {
    return [...this.position, ...this.rotation];
  }
}

export function createScenesUI(scenesInThisWorld = []) {
  const scenesSection = ensureSection('scenes', 'right', 'Scenes', 'plain');

  renderUnifiedScenes(scenesSection.content, uiState.commentsModel || {}, scenesInThisWorld).catch((error) => {
    console.error('Failed to load scenes panel:', error);
    scenesSection.content.innerHTML = '<div class="sw-empty">Failed to load scenes.</div>';
  });

  if (!uiState.sceneRefreshBound) {
    uiState.sceneRefreshBound = true;
    document.addEventListener('sceneDataChanged', () => {
      createScenesUI();
    });
  }

  return scenesSection.el;
}

export function createExitUI() {
  ensureLeftExitButton();
  return uiState.leftExitButton;
}

export function createJoystickUI() {
  if (!isMobileDevice()) return null;
  if (uiState.mobileJoystick) return uiState.mobileJoystick;

  const joystickUI = document.createElement('div');
  joystickUI.className = 'floating-ui joystick-ui ui-visible';
  joystickUI.id = 'joystick';
  joystickUI.style.position = 'fixed';
  joystickUI.style.left = '50px';
  joystickUI.style.bottom = '12%';
  joystickUI.style.zIndex = '55';

  const container = document.getElementById('container') || document.body;
  container.appendChild(joystickUI);

  const joystick = nipplejs.create({
    zone: joystickUI,
    mode: 'static',
    position: { left: '50%', bottom: '50%' },
    color: 'white',
    size: 100
  });

  joystick.on('move', (evt, data) => {
    const force = Math.min(data.force, 1.0);
    const moveEvent = new CustomEvent('joystickMove', {
      detail: {
        forward: Math.max(Math.min(data.vector.y * force, 1.0), -1.0),
        side: Math.max(Math.min(data.vector.x * force, 1.0), -1.0),
        force
      }
    });
    document.dispatchEvent(moveEvent);
  });

  joystick.on('end', () => {
    document.dispatchEvent(new CustomEvent('joystickMove', {
      detail: { forward: 0, side: 0, force: 0 }
    }));
  });

  uiState.mobileJoystick = joystickUI;
  return joystickUI;
}

export function createActionUI() {
  if (!isMobileDevice()) return null;
  if (uiState.mobileAction) return uiState.mobileAction;

  const actionUI = document.createElement('div');
  actionUI.className = 'floating-ui action-ui ui-visible';
  actionUI.style.position = 'fixed';
  actionUI.style.right = '50px';
  actionUI.style.bottom = '12%';
  actionUI.style.zIndex = '55';
  actionUI.innerHTML = `<button class="jump-button" id="jumpButton">Jump</button>`;

  const container = document.getElementById('container') || document.body;
  container.appendChild(actionUI);

  const jumpButton = actionUI.querySelector('#jumpButton');
  jumpButton.addEventListener('touchstart', (e) => {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('jumpAction', { detail: { jump: true } }));
  });
  jumpButton.addEventListener('touchend', (e) => {
    e.preventDefault();
    document.dispatchEvent(new CustomEvent('jumpAction', { detail: { jump: false } }));
  });

  uiState.mobileAction = actionUI;
  return actionUI;
}

export function createGuideUI() {
  const tutorialSection = ensureSection('tutorial', 'left', 'Tutorial', 'toggle', true);
  const mobile = isMobileDevice();

  const wrapper = document.createElement('div');
  const guideImage = document.createElement('img');
  guideImage.className = 'sw-tutorial-image';
  guideImage.src = mobile ? '/static/guide_mobile.jpeg' : '/static/guide_desktop.jpeg';
  guideImage.alt = 'Tutorial guide';

  const tips = document.createElement('ul');
  tips.className = 'sw-helper-list';
  tips.innerHTML = `
    <li>Click canvas to hide panels and lock pointer.</li>
    <li>Press <code>ESC</code> to show panels again.</li>
    <li>Use Scene coordinates on the right to jump instantly.</li>
  `;

  wrapper.appendChild(guideImage);
  wrapper.appendChild(tips);
  replaceSectionContent(tutorialSection, wrapper);

  return tutorialSection.el;
}

export function teleport(position, rotation) {
  document.dispatchEvent(new CustomEvent('teleportToScene', {
    detail: { position, rotation }
  }));
}
