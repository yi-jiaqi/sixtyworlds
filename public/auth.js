const AUTH_CONFIG = {
  domain: 'https://us-east-2arf7gdgij.auth.us-east-2.amazoncognito.com',
  clientId: '7gker7fo6ed1bt3k9tvhotvklg',
  redirectUri: window.location.origin + '/home.html',
  logoutRedirectUri: window.location.origin + '/home.html',
  scopes: ['openid', 'email', 'profile']
};

export function getAuthUrl() {
  const params = new URLSearchParams({
    response_type: 'token',
    client_id: AUTH_CONFIG.clientId,
    redirect_uri: AUTH_CONFIG.redirectUri,
    scope: AUTH_CONFIG.scopes.join(' ')
  });
  return `${AUTH_CONFIG.domain}/login?${params.toString()}`;
}

export function getLogoutUrl() {
  const params = new URLSearchParams({
    client_id: AUTH_CONFIG.clientId,
    logout_uri: AUTH_CONFIG.logoutRedirectUri
  });
  return `${AUTH_CONFIG.domain}/logout?${params.toString()}`;
}

export function storeTokenFromUrl() {
  if (!window.location.hash) return null;
  const hash = window.location.hash.replace('#', '');
  const params = new URLSearchParams(hash);
  const token = params.get('id_token');
  if (token) {
    localStorage.setItem('id_token', token);
    // Clean URL
    history.replaceState({}, document.title, window.location.pathname + window.location.search);
    return token;
  }
  return null;
}

export function getStoredToken() {
  return localStorage.getItem('id_token');
}

export function clearStoredToken() {
  localStorage.removeItem('id_token');
}

export function decodeJwt(token) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = payload.padEnd(Math.ceil(payload.length / 4) * 4, '=');
    const json = atob(padded);
    return JSON.parse(json);
  } catch (e) {
    return null;
  }
}

export function getUserInfo() {
  const token = getStoredToken();
  return decodeJwt(token);
}

export async function authFetch(url, options = {}) {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(url, { ...options, headers });
}
