// OneDrive 連携（Microsoft Graph / サインインは PKCE 方式）
//
// OneDrive 上の保存形式（1現場 = 1フォルダ）:
//   LOCKSMITH GATE/<現場名>/project.json
//                    drawings/<id>.json, <id>.jpg
//                    items/<id>.json
//                    photos/<id>.json, <id>.jpg
// 項目ごとにファイルを分けるので、複数人が別々の扉を同時に編集しても衝突しない。
// 同じ項目を 2 人が直したときは、欄ごとに合わせる（_base = 最後に OneDrive と同じだった中身と比べ、
// この端末で変えた欄はこの端末の値、ほかは OneDrive の値）。同じ欄を 2 人が変えたときは、あとから直した方（_mtime が新しい方）。
// OneDrive から来た中身は、そのまま信用せずに clean() で形を確かめてから入れる。
import * as db from './db.js';

// Microsoft Entra（Azure）に登録したアプリの「アプリケーション (クライアント) ID」
export const CLIENT_ID = 'f64b9876-fae8-4a47-981d-41b2692bdf31';

const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 保存できなくても続行 */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* noop */ } },
};
// 開発・テスト用の差し替え（通常は使わない）
const cfg = {
  clientId: ls.get('genba.dev.clientId') || CLIENT_ID,
  authBase: ls.get('genba.dev.authBase') || 'https://login.microsoftonline.com/common/oauth2/v2.0',
  graph: ls.get('genba.dev.graphBase') || 'https://graph.microsoft.com/v1.0',
};
const SCOPES = 'openid profile offline_access User.Read Files.ReadWrite.All';
const ROOT_NAME = 'LOCKSMITH GATE';
const SUBS = ['drawings', 'items', 'photos'];
const BLOB_STORES = new Set(['drawings', 'photos']);
const LOCAL_KEYS = new Set(['blob', 'thumb', '_etag', '_dirty', '_blobDone', '_base', 'cloud']);
const K_TOKEN = 'genba.od.token';
const K_ME = 'genba.od.me';
const K_PKCE = 'genba.od.pkce';

function offlineErr() {
  const err = new Error('OneDrive に接続できません（電波を確認してください）');
  err.offline = true;
  return err;
}

export class NeedLogin extends Error {
  constructor() { super('OneDrive に再ログインしてください'); this.needLogin = true; }
}

// ------------------------------------------------------------
// サインイン
// ------------------------------------------------------------
// ログイン後の戻り先は、Microsoft に登録済みの「https://bowwow000.github.io/ryo/」（アプリの一つ上）。
// そこ（アプリ一覧のページ）が gate/ へそのまま送り返す
const redirectUri = () => new URL('..', location.origin + location.pathname).href;
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function randStr(n = 32) { const a = new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); }
async function challenge(v) { return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))); }

const loadTok = () => { try { return JSON.parse(ls.get(K_TOKEN) || 'null'); } catch { return null; } };
const saveTok = (t) => ls.set(K_TOKEN, JSON.stringify(t));

export const isConfigured = () => !!cfg.clientId;
export const account = () => { try { return JSON.parse(ls.get(K_ME) || 'null'); } catch { return null; } };
export function hasSession() { const t = loadTok(); return !!(t && (t.refresh || t.exp > Date.now())); }

export async function login() {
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
export async function handleRedirect() {
  const p = new URLSearchParams(location.search);
  if (!p.has('code') && !p.has('error')) return false;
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

export function logout() { ls.del(K_TOKEN); ls.del(K_ME); setStatus('off'); }

// ------------------------------------------------------------
// Microsoft Graph 呼び出し
// ------------------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const enc = (s) => encodeURIComponent(s);
const JSON_HDR = { 'Content-Type': 'application/json' };

async function g(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const url = path.startsWith('http') ? path : cfg.graph + path;
  let force = false;
  for (let attempt = 0; attempt < 4; attempt++) {
    const tok = await getToken(force);
    force = false;
    if (!tok) throw new NeedLogin();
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

// ------------------------------------------------------------
// OneDrive・バックアップから来た中身の確かめ（共有相手が細工したファイルを置いても、画面を壊されないように）
// ------------------------------------------------------------
const ID_OK = /^[A-Za-z0-9_.\-]{1,100}$/;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
// store の 1 件を確かめて返す。使えない形なら null。id・projectId は呼び出し側の値を優先する
export function clean(store, raw, id, pid) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = {};
  for (const [k, v] of Object.entries(raw)) {
    if (LOCAL_KEYS.has(k) || k === '__proto__') continue;
    if (k[0] === '_' && k !== '_mtime' && k !== '_hw2') continue;
    r[k] = v;
  }
  r.id = id ?? r.id;
  if (typeof r.id !== 'string' || !ID_OK.test(r.id)) return null;
  if (!num(r._mtime)) delete r._mtime;
  for (const k of ['createdAt', 'updatedAt', 'order']) if (k in r && !num(r[k])) delete r[k];
  if (store === 'projects') {
    r.name = String(r.name ?? '').slice(0, 200) || '現場';
    if ('address' in r) r.address = String(r.address ?? '');
    return r;
  }
  r.projectId = pid ?? r.projectId;
  if (typeof r.projectId !== 'string' || !ID_OK.test(r.projectId)) return null;
  if (store === 'drawings') {
    r.name = String(r.name ?? '');
    r.width = +r.width; r.height = +r.height;
    if (!(r.width > 0 && r.height > 0)) return null;
  } else if (store === 'items') {
    if (typeof r.drawingId !== 'string' || !ID_OK.test(r.drawingId)) return null;
    if (r.type !== 'memo' && r.type !== 'text') delete r.type;
    // 機器（制御盤・リーダーなど）は type: 'memo' に dev: 1 を付けたもの。doors はつながる扉の id
    // 履歴（不具合対応・交換）は type: 'memo' に log: 1。of はどの扉・機器のものか。図面には置かない（drawingId は 'log'）
    if (r.type === 'memo' && r.log) {
      if (typeof r.of !== 'string' || !ID_OK.test(r.of)) return null;
      r.log = 1; r.drawingId = 'log'; delete r.dev;
      for (const k of ['ofCode', 'at', 'trouble', 'act', 'res', 'part', 'from', 'toMaker', 'toModel', 'note', 'by']) r[k] = String(r[k] ?? '');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(r.at)) r.at = '';
    } else delete r.log;
    if (r.type === 'memo' && r.dev) r.dev = 1; else delete r.dev;
    if (Array.isArray(r.doors)) r.doors = r.doors.filter((x) => typeof x === 'string' && ID_OK.test(x)).slice(0, 500); else delete r.doors;
    for (const k of ['x', 'y']) r[k] = num(r[k]) ? Math.min(1, Math.max(0, r[k])) : 0.5;
    if (!num(r.lx) || !num(r.ly)) { delete r.lx; delete r.ly; }
  } else if (store === 'photos') {
    if (typeof r.itemId !== 'string' || !ID_OK.test(r.itemId)) return null;
    for (const k of ['width', 'height']) { r[k] = +r[k]; if (!(r[k] > 0)) delete r[k]; }
    r.caption = String(r.caption ?? '');
    if (r.board && (typeof r.board !== 'object' || Array.isArray(r.board))) delete r.board;
    if (r.board) r.board = { on: r.board.on ? 1 : 0, pos: String(r.board.pos || 'bl').slice(0, 2), size: String(r.board.size || 'm').slice(0, 1), style: r.board.style === 'green' ? 'green' : 'white' };
  }
  return r;
}

const J = (v) => JSON.stringify(v);
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
// この端末で直した loc と、OneDrive の remote（どちらも前回の同期のあとに変わっている）を合わせる。
// 返す rec は OneDrive に置く形。same = OneDrive の中身のままでよい（送らなくてよい）
function merge(loc, remote) {
  const L = toRemote(loc);
  const base = loc._base ? parse(loc._base) : null;
  const newerLocal = (L._mtime || 0) >= (remote._mtime || 0);
  if (!base) return newerLocal ? { rec: L, same: false } : { rec: remote, same: true };   // 比べる元がない（前の版のデータ）: あとから直した方
  const out = { ...remote };
  let changed = false;
  for (const k of new Set([...Object.keys(L), ...Object.keys(base)])) {
    if (k === '_mtime' || k === 'updatedAt' || k === 'id') continue;
    const l = J(L[k]), b = J(base[k]), r = J(remote[k]);
    if (l === b || l === r) continue;        // この端末では変えていない / 同じ値
    if (r !== b && !newerLocal) continue;    // 2 人とも変えた → あとから直した方
    if (L[k] === undefined) delete out[k]; else out[k] = L[k];
    changed = true;
  }
  if (changed) {
    out._mtime = Math.max(L._mtime || 0, remote._mtime || 0);
    if (L.updatedAt || remote.updatedAt) out.updatedAt = Math.max(L.updatedAt || 0, remote.updatedAt || 0);
  }
  return { rec: out, same: !changed };
}

const safeName = (s) => (String(s).replace(/[\\/:*?"<>|#%]/g, '_').trim() || '現場').slice(0, 100);
const toRemote = (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !LOCAL_KEYS.has(k)));

// ------------------------------------------------------------
// 現場とフォルダの結び付け
// ------------------------------------------------------------
async function markAllDirty(pid) {
  for (const s of ['projects', ...SUBS]) {
    const rows = s === 'projects' ? [await db.get('projects', pid)] : await db.by(s, 'projectId', pid);
    for (const r of rows) {
      if (!r) continue;
      r._dirty = true;
      r._mtime ||= Date.now();
      delete r._etag;
      delete r._base;
      delete r._blobDone;
      await db.putRaw(s, r);
    }
  }
}

// 端末の現場を自分の OneDrive に保存して同期を始める
export async function linkProject(pid) {
  const p = await db.get('projects', pid);
  const root = await myRoot();
  // 同じ現場がもう OneDrive にある（ほかの端末が先に保存した）ときは、2 つ目を作らずにそこへ合流する
  for (const d of await listAll(root.driveId, root.id)) {
    if (!d.folder) continue;
    let j = null;
    try { j = await (await g(`/drives/${root.driveId}/items/${d.id}:/project.json:/content`, { raw: true })).json(); } catch (e) { if (e.needLogin || e.offline) throw e; }
    if (j && j.id === pid) { await openCloudProject({ name: d.name, driveId: root.driveId, folderId: d.id }); return 'joined'; }
  }
  const f = await g(`/drives/${root.driveId}/items/${root.id}/children`, {
    method: 'POST', headers: JSON_HDR,
    body: JSON.stringify({ name: safeName(p.name), folder: {}, '@microsoft.graph.conflictBehavior': 'rename' }),
  });
  const sub = await prepareFolders(root.driveId, f.id);
  p.cloud = { provider: 'onedrive', driveId: root.driveId, folderId: f.id, sub, webUrl: f.webUrl || '' };
  await db.putRaw('projects', p);
  await markAllDirty(pid);
  await syncAll();
}

// OneDrive 上の現場（自分のもの + 共有されたもの）の一覧
export async function listCloudProjects() {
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
export async function resolveShareLink(url) {
  const id = 'u!' + btoa(unescape(encodeURIComponent(url.trim()))).replace(/=+$/, '').replace(/\//g, '_').replace(/\+/g, '-');
  const it = await g(`/shares/${id}/driveItem`);
  if (!it.folder) throw new Error('フォルダの共有リンクを貼り付けてください');
  return { name: it.name, driveId: it.parentReference.driveId, folderId: it.id, shared: true };
}

// OneDrive の現場フォルダをこの端末に取り込む（以後は自動同期）
export async function openCloudProject(entry) {
  const files = await listAll(entry.driveId, entry.folderId);
  const pj = files.find((f) => f.name === 'project.json');
  if (!pj) throw new Error('このフォルダは「LOCKSMITH GATE」の現場ではありません');
  const remote = clean('projects', await (await download(entry.driveId, pj)).json().catch(() => null));
  if (!remote) throw new Error('このフォルダの現場のデータを読めませんでした');
  const existing = await db.get('projects', remote.id);
  if (existing?.cloud && existing.cloud.folderId !== entry.folderId) {
    // そのまま開くと、今のフォルダにだけある扉・写真がこの端末から消えてしまうので、開かない
    throw new Error(`「${existing.name}」は、もう OneDrive の別のフォルダとつながっています。OneDrive に同じ現場のフォルダが 2 つあります（選んだのは「${entry.name}」）。使わない方のフォルダを OneDrive で消してください`);
  }
  const sub = await prepareFolders(entry.driveId, entry.folderId);
  const webUrl = (await g(`/drives/${entry.driveId}/items/${entry.folderId}?$select=webUrl`).catch(() => ({}))).webUrl || '';
  const cloud = { provider: 'onedrive', driveId: entry.driveId, folderId: entry.folderId, sub, webUrl };
  if (existing && !existing.cloud) {
    // この端末にも同じ現場がある（バックアップから入れた、など）: 消さずに合わせる。
    // 両方にある扉・写真は、あとから直した方。片方にしかないものは、どちらも残す
    await db.putRaw('projects', { ...existing, cloud });
    await markAllDirty(remote.id);
  } else {
    await db.putRaw('projects', { ...(existing || {}), ...remote, cloud, _etag: pj.eTag, _dirty: false, _base: J(remote) });
  }
  await syncAll();
  return remote.id;
}

// ------------------------------------------------------------
// 同期
// ------------------------------------------------------------
let thumbMaker = async (blob) => blob;
export function setThumbMaker(fn) { thumbMaker = fn; }

const statusListeners = new Set();
export const status = { state: 'off', at: 0, msg: '' };
function setStatus(state, msg = '') {
  Object.assign(status, { state, msg }, state === 'ok' ? { at: Date.now() } : {});
  statusListeners.forEach((fn) => { try { fn(status); } catch (e) { console.error(e); } });
}
export function onStatus(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn); }

const changeListeners = new Set();
export function onRemoteChange(fn) { changeListeners.add(fn); return () => changeListeners.delete(fn); }

async function syncProject(pid) {
  let p = await db.get('projects', pid);
  const c = p?.cloud;
  if (!c) return false;
  let changed = false;

  // 1) 削除の反映
  for (const t of await db.by('tombstones', 'projectId', pid)) {
    const folder = c.sub[t.store];
    if (folder) {
      await removeByName(c.driveId, folder, t.id + '.json');
      if (BLOB_STORES.has(t.store)) { await removeByName(c.driveId, folder, t.id + '.jpg'); if (t.store === 'photos') await removeByName(c.driveId, folder, t.id + '.t.jpg'); }
    }
    await db.delRaw('tombstones', t.id);
  }

  // 前の版で同期したデータには「比べる元（_base）」がない。未送信でなければ OneDrive と同じ中身なので、今の中身を控えにする
  for (const s of ['projects', ...SUBS]) {
    const rows = s === 'projects' ? [p] : await db.by(s, 'projectId', pid);
    for (const r of rows) {
      if (r._etag && !r._dirty && !r._base) await db.patchRaw(s, r.id, (cur) => (cur && cur._etag && !cur._dirty && !cur._base ? { ...cur, _base: J(toRemote(cur)) } : null));
    }
  }

  // 2) OneDrive の今の一覧（送る前に見て、ほかの人の変更を上書きしないようにする）
  const names = { projects: new Map((await listAll(c.driveId, c.folderId)).map((f) => [f.name, f])) };
  for (const s of SUBS) names[s] = new Map((await listAll(c.driveId, c.sub[s])).map((f) => [f.name, f]));
  const folderOf = (s) => (s === 'projects' ? c.folderId : c.sub[s]);
  const fileOf = (s, id) => (s === 'projects' ? 'project.json' : id + '.json');

  // OneDrive の中身をこの端末に入れる。入れたら true。
  // その間に画面で直されていたら入れない（次の回に合わせる）。mtime を渡したときは、その時刻の編集までは上書きしてよい
  const applyRemote = async (s, id, remote, f, mtime) => {
    const loc = await db.get(s, id);
    let blob, thumb;
    if (BLOB_STORES.has(s) && !(loc?.blob || (s === 'photos' && loc?.thumb))) {
      const bf = names[s].get(id + '.jpg');
      if (!bf) return false; // 画像の送信がまだ終わっていない → 次回
      if (s === 'photos') {
        // 写真: 元の写真は、開いたとき・報告書を作るときに取ってくる（fetchFull）。ここでは見本だけ
        const tf = names[s].get(id + '.t.jpg');
        thumb = tf ? new Blob([await (await download(c.driveId, tf)).blob()], { type: 'image/jpeg' }) : await remoteThumb(c.driveId, bf);
      } else {
        blob = new Blob([await (await download(c.driveId, bf)).blob()], { type: 'image/jpeg' });
        thumb = await thumbMaker(blob, 480);
      }
    }
    return !!(await db.patchRaw(s, id, (cur) => {
      if (cur?._dirty && !(mtime !== undefined && cur._mtime === mtime)) return null;
      const rec = { ...remote, _etag: f.eTag, _dirty: false, _blobDone: true, _base: J(remote) };
      if (cur?.blob || blob) rec.blob = cur?.blob || blob;
      if (cur?.thumb || thumb) rec.thumb = cur?.thumb || thumb;
      if (s === 'projects') rec.cloud = cur?.cloud || c;
      return rec;
    }));
  };

  // 3) この端末の変更を送信
  const send = async (s, id) => {
    const rec = await db.get(s, id);
    if (!rec?._dirty) return;
    const folder = folderOf(s), name = fileOf(s, id);
    const f = names[s].get(name);
    let body = toRemote(rec), merged = false;
    if (f && f.eTag !== rec._etag) {
      // 前に同期したあとで、ほかの人も同じものを直している → 合わせる
      const remote = clean(s, await (await download(c.driveId, f)).json().catch(() => null), id, s === 'projects' ? undefined : pid);
      if (remote) {
        const m = merge(rec, remote);
        if (m.same) { if (await applyRemote(s, id, remote, f, rec._mtime)) changed = true; return; }
        body = m.rec; merged = J(body) !== J(toRemote(rec));
      }
    }
    if (BLOB_STORES.has(s) && rec.blob) {
      // 画像は、OneDrive にまだないときだけ送る（もうある元の写真を上書きしない）
      if (!names[s].has(id + '.jpg')) await upload(c.driveId, folder, id + '.jpg', rec.blob, 'image/jpeg');
      // 写真は小さい見本も置く（ほかの端末は、まず見本だけを取ってくる）
      if (s === 'photos' && rec.thumb && !names[s].has(id + '.t.jpg')) await upload(c.driveId, folder, id + '.t.jpg', rec.thumb, 'image/jpeg');
    }
    const res = await upload(c.driveId, folder, name, new Blob([J(body)], { type: 'application/json' }), 'application/json');
    names[s].set(name, { ...(f || {}), id: res.id, name, eTag: res.eTag });
    await db.patchRaw(s, id, (cur) => {
      if (!cur) return null;
      const same = cur._mtime === rec._mtime;   // 送っている間に画面で直されていない
      let next;
      if (same) {
        next = { ...body };
        for (const k of LOCAL_KEYS) if (cur[k] !== undefined) next[k] = cur[k];
        next._dirty = false;
      } else {
        // 送っている間にも画面で直された: その間に変えていない欄だけ、合わせた結果にそろえる（まだ「未送信」のまま）
        next = { ...cur };
        for (const k of new Set([...Object.keys(body), ...Object.keys(toRemote(rec))])) {
          if (k === '_mtime' || k === 'updatedAt' || J(cur[k]) !== J(rec[k])) continue;
          if (body[k] === undefined) delete next[k]; else next[k] = body[k];
        }
      }
      next._etag = res.eTag;
      next._blobDone = true;
      next._base = J(body);
      return next;
    });
    if (merged) changed = true;
  };
  await send('projects', pid);
  for (const s of SUBS) {
    for (const r of await db.by(s, 'projectId', pid)) if (r._dirty) await send(s, r.id);
  }

  // 4) 他の人の変更を受信
  const recv = async (s, id, loc) => {
    const f = names[s].get(fileOf(s, id));
    if (!f || (loc && (loc._etag === f.eTag || loc._dirty))) return;
    const remote = clean(s, await (await download(c.driveId, f)).json().catch(() => null), id, s === 'projects' ? undefined : pid);
    if (remote && await applyRemote(s, id, remote, f)) changed = true;
  };
  await recv('projects', pid, await db.get('projects', pid));
  for (const s of SUBS) {
    const locals = new Map((await db.by(s, 'projectId', pid)).map((r) => [r.id, r]));
    for (const name of names[s].keys()) {
      if (!name.endsWith('.json')) continue;
      const id = name.slice(0, -5);
      if (!ID_OK.test(id)) continue;
      await recv(s, id, locals.get(id));
    }
    // 他の人が削除したもの（その間に画面で直していたら消さない）
    for (const loc of locals.values()) {
      if (loc._etag && !loc._dirty && !names[s].has(loc.id + '.json')) {
        if (await db.patchRaw(s, loc.id, (cur) => (cur && cur._etag && !cur._dirty ? 'delete' : null))) changed = true;
      }
    }
  }
  return changed;
}

// 前の写真（見本を置いていない）は、OneDrive の縮小画像を使う。取れなければ元の写真から作る
async function remoteThumb(driveId, item) {
  try {
    const r = await g(`/drives/${driveId}/items/${item.id}/thumbnails/0/medium/content`, { raw: true });
    const b = await r.blob(); if (b.size > 100) return new Blob([b], { type: 'image/jpeg' });
  } catch { /* 下へ */ }
  return thumbMaker(new Blob([await (await download(driveId, item)).blob()], { type: 'image/jpeg' }), 360);
}

// 元の写真を OneDrive から取ってきて、この端末に入れる（なければ null。電波がないときは例外）
export async function fetchFull(ph) {
  if (ph.blob) return ph.blob;
  const p = await db.get('projects', ph.projectId), c = p?.cloud; if (!c?.sub?.photos) return null;
  const r = await g(`/drives/${c.driveId}/items/${c.sub.photos}:/${enc(ph.id + '.jpg')}:/content`, { raw: true });
  const blob = new Blob([await r.blob()], { type: 'image/jpeg' });
  const cur = await db.get('photos', ph.id);
  if (cur) { cur.blob = blob; await db.putRaw('photos', cur); }
  ph.blob = blob;
  return blob;
}

// この端末の元の写真を消して、容量を空ける（OneDrive に送り終えたものだけ。見本は残す）。消した枚数を返す
export async function freePhotos(pid) {
  let n = 0;
  for (const ph of await db.by('photos', 'projectId', pid)) {
    if (!ph.blob || ph._dirty || !ph._blobDone || !ph.thumb) continue;
    delete ph.blob; await db.putRaw('photos', ph); n++;
  }
  return n;
}

let running = null;
let again = false;
export function syncAll() {
  if (!hasSession() || !isConfigured()) return Promise.resolve(false);
  if (running) { again = true; return running; }
  running = (async () => {
    let changed = false;
    do {
      again = false;
      setStatus('syncing');
      try {
        const projects = (await db.all('projects')).filter((p) => p.cloud?.provider === 'onedrive');
        const errors = [];
        for (const p of projects) {
          try {
            if (await syncProject(p.id)) changed = true;
          } catch (e) {
            if (e.needLogin || e.offline) throw e;
            console.error(e);
            errors.push(`${p.name}: ${e.status === 403 ? '書き込み権限がありません' : e.message}`);
          }
        }
        setStatus(errors.length ? 'error' : 'ok', errors.join(' / '));
      } catch (e) {
        console.warn(e);
        setStatus(e.needLogin ? 'login' : e.offline ? 'offline' : 'error', e.message);
        again = false;
      }
    } while (again);
    if (changed) changeListeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    return changed;
  })().finally(() => { running = null; });
  return running;
}

// 自動同期: 変更の数秒後 / 30秒ごと / アプリに戻ってきたとき
let pushTimer = null;
export function startAutoSync() {
  if (startAutoSync.started) return;
  startAutoSync.started = true;
  db.onChange(() => {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => syncAll(), 2500);
  });
  setInterval(() => { if (document.visibilityState === 'visible') syncAll(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') syncAll(); });
  window.addEventListener('online', () => syncAll());
  if (hasSession()) setStatus('idle');
  else if (account()) setStatus('login');
}
