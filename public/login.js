import {
  getActiveAuthProvider,
  getAuthUrl,
  getUserInfo,
  ensureAuthSession,
  signInWithGoogle,
  signInWithEmail
} from './auth.js';

const els = {
  googleLoginBtn: document.getElementById('googleLoginBtn'),
  emailInput: document.getElementById('emailInput'),
  passwordInput: document.getElementById('passwordInput'),
  emailSignInBtn: document.getElementById('emailSignInBtn'),
  emailSignUpBtn: document.getElementById('emailSignUpBtn'),
  loginStatus: document.getElementById('loginStatus')
};

function getSafeNextPath() {
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('next') || '/profile.html';
  if (!raw.startsWith('/') || raw.startsWith('//')) return '/profile.html';
  return raw;
}

function shouldAutoGoogle() {
  const params = new URLSearchParams(window.location.search);
  return params.get('auto') === 'google';
}

function setStatus(message, mode = '') {
  if (!els.loginStatus) return;
  els.loginStatus.className = `login-status ${mode}`.trim();
  els.loginStatus.textContent = message;
}

function redirectNext() {
  const nextPath = getSafeNextPath();
  window.location.href = nextPath;
}

function readCredentials() {
  const email = String(els.emailInput?.value || '').trim();
  const password = String(els.passwordInput?.value || '');
  return { email, password };
}

async function handleGoogleLogin() {
  setStatus('Opening Google sign-in...');
  const result = await signInWithGoogle({ preferRedirect: false, nextPath: getSafeNextPath() });
  if (result?.redirecting) return;
  setStatus('Signed in successfully.', 'success');
  redirectNext();
}

async function handleEmailLogin(createAccount) {
  const { email, password } = readCredentials();
  if (!email || !password) {
    setStatus('Please enter both email and password.', 'error');
    return;
  }

  setStatus(createAccount ? 'Creating account...' : 'Signing in...');
  await signInWithEmail(email, password, { createAccount });
  setStatus(createAccount ? 'Account created. Redirecting...' : 'Signed in. Redirecting...', 'success');
  redirectNext();
}

function bindEvents() {
  if (els.googleLoginBtn) {
    els.googleLoginBtn.addEventListener('click', () => {
      handleGoogleLogin().catch((err) => {
        console.error('google login failed:', err);
        setStatus(`Google sign-in failed: ${err?.message || 'unknown error'}`, 'error');
      });
    });
  }

  if (els.emailSignInBtn) {
    els.emailSignInBtn.addEventListener('click', () => {
      handleEmailLogin(false).catch((err) => {
        console.error('email sign-in failed:', err);
        setStatus(`Email sign-in failed: ${err?.message || 'unknown error'}`, 'error');
      });
    });
  }

  if (els.emailSignUpBtn) {
    els.emailSignUpBtn.addEventListener('click', () => {
      handleEmailLogin(true).catch((err) => {
        console.error('email sign-up failed:', err);
        setStatus(`Create account failed: ${err?.message || 'unknown error'}`, 'error');
      });
    });
  }
}

async function init() {
  const provider = getActiveAuthProvider();
  if (provider !== 'firebase') {
    window.location.href = getAuthUrl(getSafeNextPath());
    return;
  }

  await ensureAuthSession();
  if (getUserInfo()?.sub) {
    redirectNext();
    return;
  }

  bindEvents();

  if (shouldAutoGoogle()) {
    setTimeout(() => {
      handleGoogleLogin().catch((err) => {
        console.error('auto google login failed:', err);
        setStatus('Google login was not completed. You can try again or use email.', 'error');
      });
    }, 40);
  }
}

init().catch((err) => {
  console.error('login init error:', err);
  setStatus(`Login page failed to initialize: ${err?.message || 'unknown error'}`, 'error');
});
