// OneDrive（Microsoft Graph / サインインは PKCE 方式）。同期のしかたは cloud.js、ここは OneDrive との通信だけ
import { ls, lsJson, ROOT_NAME, SUBS, sleep, JSON_HDR, offlineErr as offErr, NeedLogin, randStr, challenge } from './cloud-common.js';

const NAME = 'OneDrive';
const offlineErr = () => offErr(NAME);

// Microsoft Entra（Azure）に登録したアプリの「アプリケーション (クライアント) ID」
const CLIENT_ID = 'f64b9876-fae8-4a47-981d-41b2692bdf31';

// 開発・テスト用の差し替え（通常は使わない）
const cfg = {
  clientId: ls.get('genba.dev.clientId') || CLIENT_ID,
  authBase: ls.get('genba.dev.authBase') || 'https://login.microsoftonline.com/common/oauth2/v2.0',
  graph: ls.get('genba.dev.graphBase') || 'https://graph.microsoft.com/v1.0',
};
const SCOPES = 'openid profile offline_access User.Read Files.ReadWrite.All';
const K_TOKEN = 'genba.od.token';
const K_ME = 'genba.od.me';
const K_PKCE = 'genba.od.pkce';

// ログイン後の戻り先は、Microsoft に登録済みの「https://bowwow000.github.io/ryo/」（アプリの一つ上）。
// そこ（アプリ一覧のページ）が gate/ へそのまま送り返す
const redirectUri = () => new URL('..', location.origin + location.pathname).href;

const loadTok = () => lsJson(K_TOKEN);
const saveTok = (t) => ls.set(K_TOKEN, JSON.stringify(t));
const isConfigured = () => !!cfg.clientId;
const account = () => lsJson(K_ME);
function hasSession() { const t = loadTok(); return !!(t && (t.refresh || t.exp > Date.now())); }

async function login() {
  if (!isConfigured()) throw new Error('OneDrive 連携の設定がまだ完了していません');
  const verifier = randStr(48);
  const state = randStr(16);
  ls.set(K_PKCE, JSON.stringify({ verifier, state, hash: location.hash }));
  const u = new URL(cfg.authBase + '/authorize');
  u.search = new URLSearchParams({
    client_id: cfg.clientId,
    response_type: 'code',
    redirect_uri: redirectUri(),
    scope: SCOPES,
    code_challenge: await challenge(verifier),
    code_challenge_method: 'S256',
    state,
    prompt: 'select_account',
  });
  location.assign(u.toString());
}

// サインイン画面から戻ってきたときの処理。戻りでなければ false
async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return false;
  if (/^[dg]\./.test(p.get('state') || '')) return false;   // Dropbox・Google の戻り
  let saved = null;
  try { saved = JSON.parse(ls.get(K_PKCE) || 'null'); } catch { /* noop */ }
  ls.del(K_PKCE);
  history.replaceState(null, '', location.origin + location.pathname + (saved?.hash || ''));
  if (p.has('error')) throw new Error(p.get('error_description') || p.get('error'));
  if (!saved || saved.state !== p.get('state')) throw new Error('ログインをやり直してください（状態が一致しません）');
  await tokenRequest({ grant_type: 'authorization_code', code: p.get('code'), code_verifier: saved.verifier, redirect_uri: redirectUri() });
  const me = await g('/me?$select=displayName,mail,userPrincipalName');
  ls.set(K_ME, JSON.stringify({ name: me.displayName, mail: me.mail || me.userPrincipalName }));
  return true;
}

async function tokenRequest(params) {
  const body = new URLSearchParams({ client_id: cfg.clientId, scope: SCOPES, ...params });
  let r;
  try { r = await fetch(cfg.authBase + '/token', { method: 'POST', body }); } catch (e) { throw offlineErr(); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(j.error_description || j.error || `サインインに失敗しました (${r.status})`);
    e.status = r.status; e.code = j.error || '';
    throw e;
  }
  const old = loadTok();
  saveTok({ access: j.access_token, refresh: j.refresh_token || old?.refresh || null, exp: Date.now() + ((j.expires_in || 3600) - 120) * 1000 });
}

let refreshing = null;
async function getToken(force = false) {
  const t = loadTok();
  if (!t) return null;
  if (!force && t.access && t.exp > Date.now()) return t.access;
  if (!t.refresh) return null;
  refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh })
    .then(() => loadTok().access)
    .catch((e) => {
      console.warn('トークン更新失敗', e);
      // 電波がない・Microsoft 側の一時的な不調のときは、ログイン情報を捨てない（電波が戻れば続きから同期できる）
      if (e.offline || !e.status || e.status >= 500 || e.status === 429) throw offlineErr();
      saveTok({ access: null, refresh: null, exp: 0 });
      return null;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

function logout() { ls.del(K_TOKEN); ls.del(K_ME); }

const enc = (s) => encodeURIComponent(s);

async function g(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const url = path.startsWith('http') ? path : cfg.graph + path;
  let force = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    const tok = await getToken(force);
    force = false;
    if (!tok) throw new NeedLogin(NAME);
    let r;
    try {
      r = await fetch(url, { method, body, headers: { Authorization: 'Bearer ' + tok, ...headers } });
    } catch (e) {
      throw offlineErr();
    }
    if (r.status === 401 && attempt === 0) { force = true; continue; }
    if (r.status === 429 || r.status === 503 || r.status === 504) {
      await sleep(Math.min(30, +r.headers.get('Retry-After') || 2 ** attempt) * 1000);
      continue;
    }
    if (!r.ok) {
      let msg = '';
      try { msg = (await r.json()).error?.message || ''; } catch { /* noop */ }
      const e = new Error(msg || `OneDrive エラー (${r.status})`);
      e.status = r.status;
      throw e;
    }
    if (raw) return r;
    if (r.status === 204) return null;
    return r.json();
  }
  throw new Error('OneDrive が混み合っています。しばらくしてから再度お試しください');
}

async function listAll(driveId, folderId) {
  const out = [];
  let url = `/drives/${driveId}/items/${folderId}/children?$top=999`;
  while (url) {
    const j = await g(url);
    out.push(...(j.value || []));
    url = j['@odata.nextLink'];
  }
  return out;
}

async function download(driveId, item) {
  const direct = item['@microsoft.graph.downloadUrl'];
  if (direct) {
    const r = await fetch(direct);
    if (r.ok) return r;
  }
  return g(`/drives/${driveId}/items/${item.id}/content`, { raw: true });
}

const upload = (driveId, folderId, name, body, type) =>
  g(`/drives/${driveId}/items/${folderId}:/${enc(name)}:/content`, { method: 'PUT', headers: { 'Content-Type': type }, body });

async function removeByName(driveId, folderId, name) {
  try { await g(`/drives/${driveId}/items/${folderId}:/${enc(name)}`, { method: 'DELETE' }); } catch (e) { if (e.status !== 404) throw e; }
}

async function ensureFolder(driveId, parentId, name) {
  try { return await g(`/drives/${driveId}/items/${parentId}:/${enc(name)}`); } catch (e) { if (e.status !== 404) throw e; }
  return g(`/drives/${driveId}/items/${parentId}/children`, {
    method: 'POST', headers: JSON_HDR,
    body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' }),
  });
}

async function myRoot() {
  const drive = await g('/me/drive?$select=id');
  const root = await g('/me/drive/root?$select=id');
  const f = await ensureFolder(drive.id, root.id, ROOT_NAME);
  return { driveId: drive.id, id: f.id };
}

async function prepareFolders(driveId, folderId) {
  const sub = {};
  for (const s of SUBS) sub[s] = (await ensureFolder(driveId, folderId, s)).id;
  return sub;
}

// 名前を指定して中身を取る
const downloadByName = (driveId, folderId, name) => g(`/drives/${driveId}/items/${folderId}:/${enc(name)}:/content`, { raw: true });

const createProjectFolder = (root, name) => g(`/drives/${root.driveId}/items/${root.id}/children`, {
  method: 'POST', headers: JSON_HDR,
  body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'rename' }),
});

const webUrl = async (driveId, folderId) => (await g(`/drives/${driveId}/items/${folderId}?$select=webUrl`).catch(() => ({}))).webUrl || '';

// OneDrive 上の現場（自分のもの + 共有されたもの）の一覧
async function listProjects() {
  const out = [];
  const root = await myRoot();
  for (const f of await listAll(root.driveId, root.id)) {
    if (f.folder) out.push({ name: f.name, driveId: root.driveId, folderId: f.id, shared: false });
  }
  try {
    const j = await g('/me/drive/sharedWithMe');
    for (const it of j.value || []) {
      const ri = it.remoteItem || it;
      if (!ri.folder || !ri.parentReference?.driveId) continue;
      out.push({
        name: ri.name || it.name, driveId: ri.parentReference.driveId, folderId: ri.id, shared: true,
        owner: ri.shared?.owner?.user?.displayName || ri.createdBy?.user?.displayName || '',
      });
    }
  } catch (e) {
    console.warn('共有アイテムの取得に失敗', e);
  }
  return out;
}

// OneDrive の共有リンク（https://...）から現場フォルダを特定
async function resolveShareLink(url) {
  const id = 'u!' + btoa(unescape(encodeURIComponent(url.trim()))).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  const it = await g(`/shares/${id}/driveItem`);
  if (!it.folder) throw new Error('フォルダの共有リンクを貼り付けてください');
  return { name: it.name, driveId: it.parentReference.driveId, folderId: it.id, shared: true };
}

// 小さい画像。取れなければ null
async function thumb(driveId, item) {
  try {
    const r = await g(`/drives/${driveId}/items/${item.id}/thumbnails/0/medium/content`, { raw: true });
    const b = await r.blob(); if (b.size > 100) return b;
  } catch { /* 元の写真から作る */ }
  return null;
}

async function remove(driveId, folderId, names) { for (const n of names) await removeByName(driveId, folderId, n); }

export default {
  id: 'onedrive', name: NAME, canShare: true, loginLabel: 'Microsoft アカウントでログイン',
  isConfigured, account, hasSession, login, handleRedirect, logout,
  myRoot, listProjects, resolveShareLink, listAll, download, downloadByName, upload, remove, createProjectFolder, prepareFolders, webUrl, thumb,
};
