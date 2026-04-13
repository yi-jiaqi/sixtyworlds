import { AUTH_PROVIDER, COGNITO_CONFIG, FIREBASE_CONFIG, isFirebaseAuthEnabled } from './auth.providers.js';

const TOKEN_KEY = 'id_token';
const USER_INFO_KEY = 'sw_user_info';
const DEFAULT_LOGIN_REDIRECT = '/profile';

// Local development mode detection
function isLocalAuthMode() {
  return AUTH_PROVIDER === 'local';
}

// Get mock user for local development
function getLocalMockUser() {
  return {
    sub: 'local-dev-user-001',
    email: 'dev@localhost',
    name: 'Local Developer',
    nickname: 'Dev'
  };
}

let firebaseRuntimePromise = null;

function safeParseJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function fallbackNickname(email, name) {
  if (name && String(name).trim()) return String(name).trim();
  if (email && String(email).includes('@')) return String(email).split('@')[0];
  return 'Explorer';
}

function normalizeUserInfo(info) {
  if (!info || typeof info !== 'object') return null;
  const sub = String(info.sub || info.user_id || '').trim();
  if (!sub) return null;

  const email = String(info.email || '').trim();
  const nickname = fallbackNickname(email, info.nickname || info.name);

  return {
    sub,
    email,
    name: String(info.name || nickname),
    nickname
  };
}

function persistToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    return;
  }
  localStorage.removeItem(TOKEN_KEY);
}

function persistUserInfo(userInfo) {
  if (!userInfo) {
    localStorage.removeItem(USER_INFO_KEY);
    return;
  }
  localStorage.setItem(USER_INFO_KEY, JSON.stringify(userInfo));
}

function persistSession(token, claimsOrUserInfo) {
  persistToken(token);
  const userInfo = normalizeUserInfo(claimsOrUserInfo);
  persistUserInfo(userInfo);
  return userInfo;
}

async function ensureFirebaseRuntime() {
  if (!isFirebaseAuthEnabled()) return null;

  if (firebaseRuntimePromise) return firebaseRuntimePromise;

  const requiredFields = ['apiKey', 'authDomain', 'projectId', 'appId'];
  const missing = requiredFields.filter((k) => !FIREBASE_CONFIG?.[k]);
  if (missing.length) {
    throw new Error(`Firebase config missing required fields: ${missing.join(', ')}`);
  }

  firebaseRuntimePromise = (async () => {
    const sdkVersion = FIREBASE_CONFIG.sdkVersion || '10.12.5';
    const [appMod, authMod] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${sdkVersion}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${sdkVersion}/firebase-auth.js`)
    ]);

    const appName = FIREBASE_CONFIG.appName || '[DEFAULT]';
    let app = appMod.getApps().find((candidate) => candidate.name === appName);
    if (!app) {
      const config = { ...FIREBASE_CONFIG };
      delete config.sdkVersion;
      delete config.appName;
      app = appName === '[DEFAULT]' ? appMod.initializeApp(config) : appMod.initializeApp(config, appName);
    }

    const auth = authMod.getAuth(app);
    await authMod.setPersistence(auth, authMod.browserLocalPersistence);
    return { auth, authMod };
  })().catch((err) => {
    firebaseRuntimePromise = null;
    throw err;
  });

  return firebaseRuntimePromise;
}

async function cacheFirebaseCurrentUser(forceRefresh = false) {
  const runtime = await ensureFirebaseRuntime();
  if (!runtime?.auth?.currentUser) return null;

  const token = await runtime.auth.currentUser.getIdToken(forceRefresh);
  const claims = decodeJwt(token) || {};
  const userInfo = persistSession(token, {
    sub: runtime.auth.currentUser.uid,
    email: runtime.auth.currentUser.email || claims.email || '',
    name: runtime.auth.currentUser.displayName || claims.name || '',
    nickname: claims.nickname || claims.name || runtime.auth.currentUser.displayName || ''
  });
  return userInfo;
}

export function getActiveAuthProvider() {
  return AUTH_PROVIDER;
}

export function getAuthUrl(nextPath = DEFAULT_LOGIN_REDIRECT) {
  // Local development: skip auth and go directly to target
  if (isLocalAuthMode()) {
    return nextPath;
  }
  
  if (isFirebaseAuthEnabled()) {
    const params = new URLSearchParams({
      auto: 'google',
      next: nextPath
    });
    return `/login?${params.toString()}`;
  }

  const params = new URLSearchParams({
    response_type: 'token',
    client_id: COGNITO_CONFIG.clientId,
    redirect_uri: COGNITO_CONFIG.redirectUri,
    scope: COGNITO_CONFIG.scopes.join(' ')
  });
  return `${COGNITO_CONFIG.domain}/login?${params.toString()}`;
}

export function getLogoutUrl() {
  // Local development: just go to home
  if (isLocalAuthMode()) {
    return '/';
  }
  
  if (isFirebaseAuthEnabled()) {
    return '/';
  }

  const params = new URLSearchParams({
    client_id: COGNITO_CONFIG.clientId,
    logout_uri: COGNITO_CONFIG.logoutRedirectUri
  });
  return `${COGNITO_CONFIG.domain}/logout?${params.toString()}`;
}

export function storeTokenFromUrl() {
  if (isFirebaseAuthEnabled()) return null;
  if (!window.location.hash) return null;

  const hash = window.location.hash.replace('#', '');
  const params = new URLSearchParams(hash);
  const token = params.get('id_token');
  if (!token) return null;

  const claims = decodeJwt(token);
  persistSession(token, claims);
  history.replaceState({}, document.title, window.location.pathname + window.location.search);
  return token;
}

export async function ensureAuthSession() {
  // Local development: auto-login with mock user
  if (isLocalAuthMode()) {
    const mockUser = getLocalMockUser();
    persistUserInfo(mockUser);
    return mockUser;
  }
  
  if (isFirebaseAuthEnabled()) {
    try {
      await completeFirebaseRedirectSignIn();
      await cacheFirebaseCurrentUser(false);
    } catch (err) {
      console.warn('ensureAuthSession(firebase) failed:', err);
    }
  } else {
    storeTokenFromUrl();
  }
  return getUserInfo();
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function clearStoredToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_INFO_KEY);
}

export function decodeJwt(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;

  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    // Use TextDecoder for proper UTF-8 support (handles Chinese characters)
    const binaryString = atob(padded);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json);
  } catch {
    return null;
  }
}

export function getUserInfo() {
  // Local development: always return mock user
  if (isLocalAuthMode()) {
    const mockUser = getLocalMockUser();
    persistUserInfo(mockUser);
    return mockUser;
  }
  
  const fromCache = normalizeUserInfo(safeParseJson(localStorage.getItem(USER_INFO_KEY)));
  if (fromCache) return fromCache;

  const token = getStoredToken();
  const claims = decodeJwt(token);
  const normalized = normalizeUserInfo(claims);
  if (normalized) persistUserInfo(normalized);
  return normalized;
}

export async function completeFirebaseRedirectSignIn() {
  if (!isFirebaseAuthEnabled()) return null;
  const { auth, authMod } = await ensureFirebaseRuntime();
  const result = await authMod.getRedirectResult(auth);
  if (result?.user) {
    return cacheFirebaseCurrentUser(false);
  }
  return null;
}

export async function signInWithGoogle(options = {}) {
  if (!isFirebaseAuthEnabled()) {
    window.location.href = getAuthUrl(options.nextPath || DEFAULT_LOGIN_REDIRECT);
    return { redirecting: true };
  }

  const { auth, authMod } = await ensureFirebaseRuntime();
  const provider = new authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const preferRedirect = options.preferRedirect === true;
  if (preferRedirect) {
    await authMod.signInWithRedirect(auth, provider);
    return { redirecting: true };
  }

  try {
    await authMod.signInWithPopup(auth, provider);
    const userInfo = await cacheFirebaseCurrentUser(true);
    return { redirecting: false, userInfo };
  } catch (err) {
    const code = String(err?.code || '');
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await authMod.signInWithRedirect(auth, provider);
      return { redirecting: true };
    }
    throw err;
  }
}

export async function signInWithEmail(email, password, options = {}) {
  if (!isFirebaseAuthEnabled()) {
    throw new Error('Email sign-in is only available when Firebase auth is enabled.');
  }

  const normalizedEmail = String(email || '').trim();
  if (!normalizedEmail || !password) {
    throw new Error('Email and password are required.');
  }

  const { auth, authMod } = await ensureFirebaseRuntime();
  if (options.createAccount) {
    await authMod.createUserWithEmailAndPassword(auth, normalizedEmail, password);
  } else {
    await authMod.signInWithEmailAndPassword(auth, normalizedEmail, password);
  }

  const userInfo = await cacheFirebaseCurrentUser(true);
  return { userInfo };
}

export async function logout() {
  // Local development: just clear local storage
  if (isLocalAuthMode()) {
    clearStoredToken();
    return '/';
  }
  
  if (isFirebaseAuthEnabled()) {
    try {
      const runtime = await ensureFirebaseRuntime();
      await runtime.authMod.signOut(runtime.auth);
    } catch (err) {
      console.warn('firebase signOut failed:', err);
    }
    clearStoredToken();
    return '/';
  }

  clearStoredToken();
  return getLogoutUrl();
}

export async function authFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  let token = getStoredToken();

  if (isFirebaseAuthEnabled()) {
    try {
      const runtime = await ensureFirebaseRuntime();
      if (runtime.auth.currentUser) {
        token = await runtime.auth.currentUser.getIdToken();
        await cacheFirebaseCurrentUser(false);
      }
    } catch (err) {
      console.warn('authFetch firebase refresh failed:', err);
    }
  }

  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...options, headers });
}

export function getApiBaseUrl() {
  if (typeof window === 'undefined') return '';
  return window.__SW_AUTH_RUNTIME__?.apiBaseUrl || '';
}

export function apiUrl(path) {
  return `${getApiBaseUrl()}${path}`;
}
