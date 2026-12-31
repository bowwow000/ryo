// Dropbox との通信だけ（同期のしかたは cloud.js）
//
// ・許可の範囲は「アプリ フォルダ」だけ（Dropbox の「アプリ」の中の、このアプリのフォルダ）。ほかのファイルは見えない。
//   Dropbox のきまりで、アプリ フォルダの中はほかの人と共有できない（同じアカウントの端末どうしで使う）。
// ・サインインは PKCE 方式。秘密の鍵（App secret）は要らない。ログインは切れない。
import { ls, lsJson, SUBS, sleep, JSON_HDR, offlineErr as offErr, NeedLogin, randStr, challenge } from './cloud-common.js';

const NAME = 'Dropbox';
const offlineErr = () => offErr(NAME);
// Dropbox に登録したアプリの「App key」（公開してよい番号。App secret は入れない）
const APP_KEY = 'rbv8y73unowt0kw';
// 開発・テスト用の差し替え（通常は使わない）
const clientId = ls.get('genba.dev.dropboxKey') || APP_KEY;
const AUTH = 'https://www.dropbox.com/oauth2/authorize';
const TOKEN = 'https://api.dropboxapi.com/oauth2/token';
const API = 'https://api.dropboxapi.com/2';
const CONTENT = 'https://content.dropboxapi.com/2';
const K_TOKEN = 'genba.db.token';
const K_ME = 'genba.db.me';
const K_PKCE = 'genba.db.pkce';

const redirectUri = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const isConfigured = () => !!clientId;
const account = () => lsJson(K_ME);
const hasSession = () => !!lsJson(K_TOKEN)?.refresh;
function logout() { ls.del(K_TOKEN); ls.del(K_ME); }

async function login() {
  const verifier = randStr(48), state = 'd.' + randStr(16);
  ls.set(K_PKCE, JSON.stringify({ verifier, state, hash: location.hash }));
  const u = new URL(AUTH);
  u.search = new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: redirectUri(), token_access_type: 'offline',
    code_challenge: await challenge(verifier), code_challenge_method: 'S256', state,
  });
  location.assign(u.toString());
}

async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!(p.get('state') || '').startsWith('d.') || !(p.has('code') || p.has('error'))) return false;
  const saved = lsJson(K_PKCE);
  ls.del(K_PKCE);
  const ok = saved && saved.state === p.get('state');
  history.replaceState(null, '', location.origin + location.pathname + ((ok && saved.hash) || ''));
  if (!ok) throw new Error('ログインをやり直してください（状態が一致しません）');
  if (p.has('error')) throw new Error(p.get('error') === 'access_denied' ? '許可されませんでした' : p.get('error_description') || p.get('error'));
  await tokenRequest({ grant_type: 'authorization_code', code: p.get('code'), code_verifier: saved.verifier, redirect_uri: redirectUri() });
  const me = await rpc('/users/get_current_account', null);
  ls.set(K_ME, JSON.stringify({ name: me.name?.display_name, mail: me.email }));
  return true;
}

async function tokenRequest(params) {
  let r;
  try { r = await fetch(TOKEN, { method: 'POST', body: new URLSearchParams({ client_id: clientId, ...params }) }); } catch { throw offlineErr(); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error_description || j.error || `サインインに失敗しました (${r.status})`); e.status = r.status; throw e; }
  const t = { access: j.access_token, refresh: j.refresh_token || lsJson(K_TOKEN)?.refresh || null, exp: Date.now() + ((j.expires_in || 14400) - 120) * 1000 };
  ls.set(K_TOKEN, JSON.stringify(t));
  return t.access;
}

let refreshing = null;
async function getToken(force) {
  const t = lsJson(K_TOKEN);
  if (!t) return null;
  if (!force && t.access && t.exp > Date.now()) return t.access;
  if (!t.refresh) return null;
  refreshing ||= tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh })
    .catch((e) => {
      // 電波がない・Dropbox 側の一時的な不調のときは、ログイン情報を捨てない
      if (e.offline || !e.status || e.status >= 500 || e.status === 429) throw offlineErr();
      ls.del(K_TOKEN);
      return null;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

async function call(url, headers, body, raw) {
  let force = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const tok = await getToken(force);
    force = false;
    if (!tok) throw new NeedLogin(NAME);
    let r;
    try { r = await fetch(url, { method: 'POST', body, headers: { Authorization: 'Bearer ' + tok, ...headers } }); } catch { throw offlineErr(); }
    if (r.ok) return raw ? r : r.json();
    if (r.status === 401 && attempt === 0) { force = true; continue; }
    if (r.status === 401) throw new NeedLogin(NAME);
    if (r.status === 429 || r.status >= 500) { await sleep(Math.min(30, +r.headers.get('Retry-After') || 2 ** attempt) * 1000); continue; }
    const text = await r.text().catch(() => '');
    let sum = '';
    try { sum = JSON.parse(text).error_summary || ''; } catch { sum = text.slice(0, 200); }
    const e = new Error(/insufficient_space/.test(sum) ? 'Dropbox の空き容量が足りません' : /not_found/.test(sum) ? 'Dropbox にファイルやフォルダが見つかりません（消した、または別のアカウントでログインしている）' : `Dropbox エラー (${r.status}) ${sum}`);
    e.status = /not_found/.test(sum) ? 404 : r.status; e.plain = true; e.summary = sum;
    throw e;
  }
  throw new Error('Dropbox が混み合っています。しばらくしてから再度お試しください');
}
const rpc = (path, arg) => call(API + path, JSON_HDR, JSON.stringify(arg));
// ヘッダーには英数字しか入れられないので、日本語は \uXXXX の形にする
const safe = (o) => JSON.stringify(o).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

const toEntry = (f) => ({ id: f.id, name: f.name, eTag: f.rev, folder: f['.tag'] === 'folder' });
// folderId はフォルダの番号（id:…）。名前を変えられても追える。'' はアプリのフォルダそのもの
async function listAll(_, folderId) {
  const out = [];
  let j = await rpc('/files/list_folder', { path: folderId, limit: 2000 });
  out.push(...j.entries.map(toEntry));
  while (j.has_more) { j = await rpc('/files/list_folder/continue', { cursor: j.cursor }); out.push(...j.entries.map(toEntry)); }
  return out;
}
const at = (folderId, name) => `${folderId}/${name}`;

const get = (path) => call(CONTENT + '/files/download', { 'Dropbox-API-Arg': safe({ path }) }, undefined, true);
const download = (_, item) => get(item.id);
const downloadByName = (_, folderId, name) => get(at(folderId, name));

const upload = async (_, folderId, name, body) => toEntry(await call(CONTENT + '/files/upload', {
  'Dropbox-API-Arg': safe({ path: at(folderId, name), mode: 'overwrite', mute: true }), 'Content-Type': 'application/octet-stream',
}, body));

async function remove(_, folderId, names) {
  for (const n of names) {
    try { await rpc('/files/delete_v2', { path: at(folderId, n) }); } catch (e) { if (e.status !== 404) throw e; }
  }
}

const myRoot = async () => ({ driveId: '', id: '' });
const webUrl = async () => 'https://www.dropbox.com/home';
async function createProjectFolder(root, name) {
  // 名前の終わりの「.」や空白は Dropbox では使えない
  const f = (await rpc('/files/create_folder_v2', { path: at(root.id, name.replace(/[. ]+$/, '') || '現場'), autorename: true })).metadata;
  return { id: f.id, name: f.name, webUrl: await webUrl() };
}
async function prepareFolders(_, folderId) {
  const files = await listAll('', folderId);
  const sub = {};
  for (const s of SUBS) {
    sub[s] = files.find((f) => f.folder && f.name === s)?.id;
    if (sub[s]) continue;
    try { sub[s] = (await rpc('/files/create_folder_v2', { path: at(folderId, s) })).metadata.id; } catch (e) {
      // 同時に別の端末が作ったとき
      if (!/conflict/.test(e.summary || '')) throw e;
      sub[s] = (await listAll('', folderId)).find((f) => f.folder && f.name === s).id;
    }
  }
  return sub;
}
const listProjects = async () => (await listAll('', '')).filter((f) => f.folder).map((f) => ({ name: f.name, driveId: '', folderId: f.id, shared: false }));

export default {
  id: 'dropbox', name: NAME, canShare: false, loginLabel: 'Dropbox でログイン',
  isConfigured, account, hasSession, login, handleRedirect, logout,
  myRoot, listProjects, listAll, download, downloadByName, upload, remove, createProjectFolder, prepareFolders, webUrl,
};
