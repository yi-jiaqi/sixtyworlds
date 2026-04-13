const defaultCognitoConfig = {
  domain: 'https://us-east-2arf7gdgij.auth.us-east-2.amazoncognito.com',
  clientId: '7gker7fo6ed1bt3k9tvhotvklg',
  redirectUri: window.location.origin + '/home.html',
  logoutRedirectUri: window.location.origin + '/home.html',
  scopes: ['openid', 'email', 'profile']
};

const runtimeConfig = window.__SW_AUTH_RUNTIME__ || {};

export const AUTH_PROVIDER = runtimeConfig.provider || 'cognito';

export const COGNITO_CONFIG = {
  ...defaultCognitoConfig,
  ...(runtimeConfig.cognito || {})
};

export const FIREBASE_CONFIG = runtimeConfig.firebase || null;

export function isFirebaseAuthEnabled() {
  return AUTH_PROVIDER === 'firebase';
}
