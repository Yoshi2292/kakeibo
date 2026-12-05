let tokenClient = null;
let accessToken = null;
let tokenExpiry = 0;
let onTokenError = () => {}; // error_callback は init 時にしか確実に渡せないため可変ハンドラ経由

export async function initAuth() {
  await waitForGIS();
  tokenClient = google.accounts.oauth2.initTokenClient({
    client_id: CONFIG.GOOGLE_CLIENT_ID,
    scope: 'openid email https://www.googleapis.com/auth/spreadsheets',
    callback: () => {},
    error_callback: (err) => onTokenError(err),
  });
}

function waitForGIS(timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    if (typeof google !== 'undefined' && google.accounts?.oauth2) {
      resolve();
      return;
    }
    const deadline = Date.now() + timeoutMs;
    const id = setInterval(() => {
      if (typeof google !== 'undefined' && google.accounts?.oauth2) {
        clearInterval(id);
        resolve();
      } else if (Date.now() > deadline) {
        clearInterval(id);
        reject(new Error('Google Identity Services の読み込みがタイムアウトしました。ネットワーク接続を確認してください。'));
      }
    }, 100);
  });
}

export function login() {
  return new Promise((resolve, reject) => {
    tokenClient.callback = (res) => {
      if (res.error) { reject(new Error(res.error)); return; }
      _storeToken(res);
      resolve();
    };
    tokenClient.requestAccessToken({ prompt: 'select_account' });
  });
}

let pendingToken = null; // 再取得中の Promise を共有（並列呼び出しで callback が上書きされるのを防ぐ）

export function getToken() {
  if (accessToken && Date.now() < tokenExpiry - 60_000) {
    return Promise.resolve(accessToken);
  }
  if (pendingToken) return pendingToken;
  pendingToken = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Google 認証の応答がありません。ページを再読み込みしてログインし直してください。'));
    }, 60_000);
    tokenClient.callback = (res) => {
      clearTimeout(timer);
      if (res.error) { reject(new Error(res.error)); return; }
      _storeToken(res);
      resolve(accessToken);
    };
    onTokenError = (err) => {
      clearTimeout(timer);
      reject(new Error(err?.type === 'popup_failed_to_open'
        ? 'ログイン用ポップアップがブロックされました。もう一度操作してください。'
        : `Google 認証に失敗しました (${err?.type ?? 'unknown'})`));
    };
    tokenClient.requestAccessToken({ prompt: '' });
  }).finally(() => { pendingToken = null; });
  return pendingToken;
}

export function isLoggedIn() {
  return !!(accessToken && Date.now() < tokenExpiry);
}

export function logout() {
  if (accessToken) {
    google.accounts.oauth2.revoke(accessToken, () => {});
  }
  accessToken = null;
  tokenExpiry = 0;
}

function _storeToken(res) {
  accessToken = res.access_token;
  tokenExpiry = Date.now() + res.expires_in * 1000;
}
