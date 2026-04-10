import {
  getUserInfo,
  ensureAuthSession,
  logout,
  apiUrl
} from './auth.js';

const state = {
  pageSize: 9,
  index: 0,
  sortMode: 'default', // default(No asc) | time(No desc) | likes(desc)
  loading: false,
  reachedEnd: false,
  models: [],
  searchPool: [],
  searchPoolLoaded: false,
  searchCandidates: [],
  query: '',
  observer: null,
  searchDebounceTimer: null,
  userInfo: null
};

const els = {
  profileSlogan: document.getElementById('profileSlogan'),
  exploreBtn: document.getElementById('exploreBtn'),
  logoutBtn: document.getElementById('logoutBtn'),
  uploadBtn: document.getElementById('uploadBtn'),
  searchInput: document.getElementById('searchInput'),
  sortTime: document.getElementById('sortTime'),
  sortLikes: document.getElementById('sortLikes'),
  modelContainer: document.getElementById('model-container'),
  sentinel: document.getElementById('sentinel'),
  searchSuggestionsList: document.getElementById('searchSuggestionsList')
};

function parseKeywords(raw) {
  if (Array.isArray(raw)) {
    return raw.map((k) => String(k).trim()).filter(Boolean);
  }

  if (typeof raw !== 'string' || !raw.trim()) return [];

  const source = raw.trim();
  try {
    const parsed = JSON.parse(source.replace(/'/g, '"'));
    if (Array.isArray(parsed)) {
      return parsed.map((k) => String(k).trim()).filter(Boolean);
    }
  } catch {
    // fall through
  }

  return source.split(',').map((k) => String(k).trim()).filter(Boolean);
}

function normalizeText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\w\u4e00-\u9fa5]+/g, ' ')
    .trim();
}

function formatNo(serial) {
  const n = Number(serial);
  if (!Number.isFinite(n) || n < 0) return `No.${serial}`;
  return `No.${String(n).padStart(2, '0')}`;
}

function formatLikes(likes) {
  const num = Number(likes || 0);
  return Number.isFinite(num) ? `${num}` : '0';
}

function formatUpload(uploadDate) {
  if (!uploadDate) return 'Unknown';
  return String(uploadDate);
}

function sortModels(models, mode) {
  const list = [...models];

  if (mode === 'likes') {
    list.sort((a, b) => {
      const likeDiff = Number(b.likes || 0) - Number(a.likes || 0);
      if (likeDiff !== 0) return likeDiff;
      return Number(b.serial || 0) - Number(a.serial || 0);
    });
    return list;
  }

  if (mode === 'time') {
    list.sort((a, b) => Number(b.serial || 0) - Number(a.serial || 0));
    return list;
  }

  list.sort((a, b) => Number(a.serial || 0) - Number(b.serial || 0));
  return list;
}

function extractPageData(data) {
  const items = Array.isArray(data) ? data : [];
  const models = [];
  let hasEnd = false;

  items.forEach((item) => {
    if (item?.isEnd) {
      hasEnd = true;
      return;
    }
    models.push(item);
  });

  return { models, hasEnd };
}

function appendUniqueModels(target, incoming) {
  const existing = new Set(target.map((m) => String(m.serial)));

  incoming.forEach((item) => {
    const key = String(item?.serial);
    if (existing.has(key)) return;
    existing.add(key);
    target.push(item);
  });
}

function createAboutRow(key, value) {
  const row = document.createElement('div');
  row.className = 'world-about-row';

  const keyNode = document.createElement('span');
  keyNode.className = 'world-about-key';
  keyNode.textContent = key;

  const valueNode = document.createElement('span');
  valueNode.className = 'world-about-value';
  valueNode.textContent = value;
  valueNode.title = value;

  row.appendChild(keyNode);
  row.appendChild(valueNode);
  return row;
}

function createWorldCard(model) {
  const card = document.createElement('article');
  card.className = 'world-card';

  const thumbLink = document.createElement('a');
  thumbLink.className = 'world-thumb-link';
  thumbLink.href = `/tour.html?serial=${encodeURIComponent(model.serial)}`;
  thumbLink.target = '_blank';
  thumbLink.rel = 'noopener noreferrer';

  const thumbWrap = document.createElement('div');
  thumbWrap.className = 'world-thumb-wrap';

  const noNode = document.createElement('div');
  noNode.className = 'world-no';
  noNode.textContent = formatNo(model.serial);

  const image = document.createElement('img');
  image.className = 'world-thumb';
  image.alt = model.model_name || 'World Preview';
  image.loading = 'lazy';
  image.decoding = 'async';
  image.src = model.preview_url || '';

  image.addEventListener('error', () => {
    thumbWrap.innerHTML = '';
    const fallback = document.createElement('div');
    fallback.className = 'world-thumb-fallback';
    fallback.textContent = 'No Preview';
    thumbWrap.appendChild(noNode);
    thumbWrap.appendChild(fallback);
  });

  const enterOverlay = document.createElement('div');
  enterOverlay.className = 'world-enter-overlay';
  enterOverlay.innerHTML = '<span class="world-enter-chip">Enter</span>';

  thumbWrap.appendChild(noNode);
  thumbWrap.appendChild(image);
  thumbWrap.appendChild(enterOverlay);
  thumbLink.appendChild(thumbWrap);

  const content = document.createElement('div');
  content.className = 'world-content';

  const title = document.createElement('h2');
  title.className = 'world-title';
  title.textContent = model.model_name || 'Untitled';
  title.title = model.model_name || 'Untitled';

  const keywordsText = parseKeywords(model.keywords).join(', ') || 'none';
  const about = document.createElement('div');
  about.className = 'world-about';
  about.appendChild(createAboutRow('Upload', formatUpload(model.upload_date)));
  about.appendChild(createAboutRow('Likes', formatLikes(model.likes)));
  about.appendChild(createAboutRow('Keywords', keywordsText));

  content.appendChild(title);
  content.appendChild(about);

  card.appendChild(thumbLink);
  card.appendChild(content);

  return card;
}

function renderWorlds(models) {
  if (!els.modelContainer) return;

  els.modelContainer.innerHTML = '';

  if (!models.length) {
    const empty = document.createElement('div');
    empty.className = 'world-empty';
    empty.textContent = state.query
      ? 'No worlds found for this search.'
      : 'No worlds yet. Share your first world.';
    els.modelContainer.appendChild(empty);
    return;
  }

  models.forEach((model) => {
    els.modelContainer.appendChild(createWorldCard(model));
  });
}

function buildSuggestions(models) {
  const unique = new Map();

  models.forEach((m) => {
    const label = `${m.model_name || 'Untitled'} - ${m.author_name || 'Anonymous'}`;
    if (!unique.has(label)) unique.set(label, m);
  });

  state.searchCandidates = Array.from(unique.keys()).slice(0, 240);
}

function hideSuggestions() {
  if (!els.searchSuggestionsList) return;
  els.searchSuggestionsList.hidden = true;
  els.searchSuggestionsList.innerHTML = '';
}

function renderSuggestions(query) {
  if (!els.searchSuggestionsList) return;

  const normalized = normalizeText(query);
  if (!normalized) {
    hideSuggestions();
    return;
  }

  const matches = state.searchCandidates
    .filter((label) => normalizeText(label).includes(normalized))
    .slice(0, 8);

  if (!matches.length) {
    hideSuggestions();
    return;
  }

  els.searchSuggestionsList.innerHTML = '';

  matches.forEach((text) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'home-search-suggestion-item';
    button.textContent = text;
    button.title = text;

    button.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });

    button.addEventListener('click', () => {
      if (els.searchInput) {
        els.searchInput.value = text;
      }
      hideSuggestions();
      applySearch().catch((error) => {
        console.error('search error:', error);
      });
    });

    els.searchSuggestionsList.appendChild(button);
  });

  els.searchSuggestionsList.hidden = false;
}

function getSearchSource() {
  if (state.searchPoolLoaded && state.searchPool.length) return state.searchPool;
  return state.models;
}

function filterByQuery(models, query) {
  const normalized = normalizeText(query);
  if (!normalized) return [...models];

  const terms = normalized.split(/\s+/).filter(Boolean);

  return models.filter((model) => {
    const haystack = normalizeText(
      `${model.model_name || ''} ${model.author_name || ''} ${formatNo(model.serial)}`
    );

    return terms.every((term) => haystack.includes(term));
  });
}

function renderBrowseMode() {
  const sorted = sortModels(state.models, state.sortMode);
  renderWorlds(sorted);
}

function renderSearchMode() {
  const source = getSearchSource();
  const filtered = sortModels(filterByQuery(source, state.query), state.sortMode);
  renderWorlds(filtered);
}

async function ensureSearchPoolLoaded() {
  if (state.searchPoolLoaded) return;

  const pool = [];
  let idx = 0;
  const chunk = 80;
  const cap = 1200;
  let done = false;

  while (!done && idx < cap) {
    const url = apiUrl(`/api/getPreviews?index=${idx}&number=${chunk}&sort=author&word=${encodeURIComponent(state.userInfo.sub)}`);
    const response = await fetch(url);

    if (!response.ok) break;

    const data = await response.json();
    const { models, hasEnd } = extractPageData(data);

    if (!models.length) break;

    appendUniqueModels(pool, models);
    idx += chunk;
    done = hasEnd;
  }

  state.searchPool = pool.length ? pool : [...state.models];
  state.searchPoolLoaded = true;
  buildSuggestions(state.searchPool);
}

async function loadNextPage() {
  if (state.loading || state.reachedEnd || state.query) return;
  state.loading = true;

  try {
    const url = apiUrl(`/api/getPreviews?index=${state.index}&number=${state.pageSize}&sort=author&word=${encodeURIComponent(state.userInfo.sub)}`);
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to load previews (${response.status})`);
    }

    const data = await response.json();
    const { models, hasEnd } = extractPageData(data);

    appendUniqueModels(state.models, models);
    state.index += state.pageSize;
    state.reachedEnd = hasEnd || models.length === 0;

    buildSuggestions(state.models);
    renderBrowseMode();

    if (state.searchPoolLoaded) {
      appendUniqueModels(state.searchPool, models);
      buildSuggestions(state.searchPool);
    }
  } catch (error) {
    console.error('loadNextPage error:', error);
  } finally {
    state.loading = false;
  }
}

async function resetAndLoadFirstPage() {
  state.index = 0;
  state.models = [];
  state.reachedEnd = false;
  renderWorlds([]);
  await loadNextPage();
}

async function applySearch() {
  state.query = (els.searchInput?.value || '').trim();

  if (!state.query) {
    renderBrowseMode();
    return;
  }

  await ensureSearchPoolLoaded();
  renderSearchMode();
}

function updateSortUI() {
  if (els.sortTime) {
    const active = state.sortMode === 'time';
    els.sortTime.classList.toggle('active', active);
    els.sortTime.setAttribute('aria-pressed', active ? 'true' : 'false');
  }

  if (els.sortLikes) {
    const active = state.sortMode === 'likes';
    els.sortLikes.classList.toggle('active', active);
    els.sortLikes.setAttribute('aria-pressed', active ? 'true' : 'false');
  }
}

async function handleSortToggle(nextMode) {
  state.sortMode = state.sortMode === nextMode ? 'default' : nextMode;
  updateSortUI();

  if (state.query) {
    renderSearchMode();
    return;
  }

  renderBrowseMode();
}

function openUploadWindow() {
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.glb,.gltf';

  fileInput.onchange = function (event) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.size > 20 * 1024 * 1024) {
      window.alert('File size must be less than 20MB.');
      return;
    }

    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!['.glb', '.gltf'].includes(ext)) {
      window.alert('Invalid file type. Please select a .glb or .gltf file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = function () {
      const arrayBuffer = reader.result;
      const mimeType = ext === '.glb' ? 'model/gltf-binary' : 'application/json';
      const blob = new Blob([arrayBuffer], { type: mimeType });
      const fileName = file.name;

      const editorWindow = window.open('/tour.html', '_blank');
      if (!editorWindow) {
        window.alert('Popup blocked. Please allow popups for this site.');
        return;
      }

      const sendPayload = () => {
        editorWindow.postMessage({ fileName, blob }, window.location.origin);
      };

      const onMessage = (messageEvent) => {
        if (messageEvent.origin !== window.location.origin) return;
        if (messageEvent.source !== editorWindow) return;
        if (messageEvent.data?.type !== 'requestData') return;
        sendPayload();
      };

      window.addEventListener('message', onMessage);
      setTimeout(sendPayload, 150);
      setTimeout(sendPayload, 650);

      const cleanup = () => {
        window.removeEventListener('message', onMessage);
      };

      const intervalId = window.setInterval(() => {
        if (editorWindow.closed) {
          window.clearInterval(intervalId);
          cleanup();
        }
      }, 1000);
    };

    reader.readAsArrayBuffer(file);
  };

  fileInput.click();
}

function bindEvents() {
  if (els.exploreBtn) {
    els.exploreBtn.addEventListener('click', () => {
      window.location.href = '/home.html';
    });
  }

  if (els.logoutBtn) {
    els.logoutBtn.addEventListener('click', () => {
      logout().then((target) => {
        window.location.href = target || '/home.html';
      }).catch((error) => {
        console.error('logout failed:', error);
        window.location.href = '/home.html';
      });
    });
  }

  if (els.uploadBtn) {
    els.uploadBtn.addEventListener('click', () => {
      openUploadWindow();
    });
  }

  if (els.sortTime) {
    els.sortTime.addEventListener('click', () => {
      handleSortToggle('time').catch((error) => {
        console.error('sort toggle error:', error);
      });
    });
  }

  if (els.sortLikes) {
    els.sortLikes.addEventListener('click', () => {
      handleSortToggle('likes').catch((error) => {
        console.error('sort toggle error:', error);
      });
    });
  }

  if (els.searchInput) {
    const onInput = () => {
      if (state.searchDebounceTimer) {
        window.clearTimeout(state.searchDebounceTimer);
      }

      state.searchDebounceTimer = window.setTimeout(() => {
        renderSuggestions(els.searchInput.value || '');
        applySearch().catch((error) => {
          console.error('search error:', error);
        });
      }, 180);
    };

    els.searchInput.addEventListener('focus', () => {
      renderSuggestions(els.searchInput.value || '');
    });

    els.searchInput.addEventListener('blur', () => {
      window.setTimeout(hideSuggestions, 120);
    });

    els.searchInput.addEventListener('input', onInput);
    els.searchInput.addEventListener('change', onInput);
  }

  document.addEventListener('click', (event) => {
    if (!els.searchSuggestionsList || !els.searchInput) return;

    const target = event.target;
    if (target instanceof Node) {
      if (els.searchSuggestionsList.contains(target) || els.searchInput.contains(target)) return;
    }

    hideSuggestions();
  });
}

function initializeObserver() {
  if (!els.sentinel) return;

  state.observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      loadNextPage().catch((error) => {
        console.error('observer load error:', error);
      });
    });
  }, {
    root: null,
    rootMargin: '320px 0px 320px 0px',
    threshold: 0.01
  });

  state.observer.observe(els.sentinel);
}

function initializeAuth() {
  const userInfo = getUserInfo();
  if (!userInfo?.sub) {
    window.location.href = '/home.html';
    return false;
  }

  state.userInfo = userInfo;

  if (els.profileSlogan) {
    const nickname = userInfo.nickname ? String(userInfo.nickname) : 'Explorer';
    els.profileSlogan.textContent = `${nickname}'s space · your uploaded models`;
  }

  return true;
}

async function init() {
  await ensureAuthSession();
  if (!initializeAuth()) return;

  bindEvents();
  updateSortUI();
  await resetAndLoadFirstPage();
  initializeObserver();
}

init().catch((error) => {
  console.error('profile init error:', error);
});
