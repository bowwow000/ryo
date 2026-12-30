// Google ドライブとの通信だけ（同期のしかたは cloud.js）
//
// ・許可の範囲は drive.file（このアプリが作ったファイルだけ）。ほかのファイルは見えない。
//   そのため、別の Google アカウントの人が作った現場は、共有されていても見えない（同じアカウントの端末どうしで使う）。
// ・秘密の鍵を置けないページなので、Google のきまりで、ログインは約 1 時間で切れる。切れたら帯を押してつなぎ直す。
// ・ドライブは同じ名前のファイルを 2 つ置けるので、名前ではなくファイルの番号（id）で扱う。
//   _etag は「番号:中身のしるし（md5）」。
import { ls, lsJson, ROOT_NAME, SUBS, sleep, JSON_HDR, offlineErr as offErr, NeedLogin, randStr } from './cloud-common.js';

const NAME = 'Google ドライブ';
const offlineErr = () => offErr(NAME);
// Google Cloud に登録したアプリの「クライアント ID」（公開してよい番号。クライアント シークレットは入れない）
const CLIENT_ID = '436943857648-40kkevvoc91e86pngbkdjld5jigvcio1.apps.googleusercontent.com';
// 開発・テスト用の差し替え（通常は使わない）
const clientId = ls.get('genba.dev.googleClientId') || CLIENT_ID;
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const API = 'https://www.googleapis.com/drive/v3';
const UP = 'https://www.googleapis.com/upload/drive/v3';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const K_TOKEN = 'genba.gd.token';
const K_ME = 'genba.gd.me';
const K_STATE = 'genba.gd.state';
const K_ROOT = 'genba.gd.root';
const FOLDER = 'application/vnd.google-apps.folder';
const FIELDS = 'id,name,mimeType,md5Checksum,parents,trashed';

const redirectUri = () => location.origin + location.pathname.replace(/[^/]*$/, '');
const isConfigured = () => !!clientId;
const account = () => lsJson(K_ME);
const token = () => { const t = lsJson(K_TOKEN); return t && t.access && t.exp > Date.now() ? t.access : null; };
const hasSession = () => !!token();
function logout() { for (const k of [K_TOKEN, K_ME, K_ROOT]) ls.del(k); }

async function login() {
  const state = 'g.' + randStr(16);
  ls.set(K_STATE, JSON.stringify({ state, hash: location.hash }));
  const me = account();
  const u = new URL(AUTH);
  u.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE, state,
    // つなぎ直しのときは、前と同じアカウントで進む（選ぶ画面を出さない）
    ...(me?.mail ? { login_hint: me.mail } : { prompt: 'select_account' }),
  });
  location.assign(u.toString());
}

// ログイン画面から戻ってきたとき（#access_token=… / #error=…）。戻りでなければ false
async function handleRedirect() {
  const p = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (!(p.get('state') || '').startsWith('g.') || !(p.has('access_token') || p.has('error'))) return false;
  const saved = lsJson(K_STATE);
  ls.del(K_STATE);
  const ok = saved && saved.state === p.get('state');
  history.replaceState(null, '', location.origin + location.pathname + ((ok && saved.hash) || ''));
  if (!ok) throw new Error('ログインをやり直してください（状態が一致しません）');
  if (p.has('error')) throw new Error(p.get('error') === 'access_denied' ? '許可されませんでした' : p.get('error'));
  if (!(p.get('scope') || '').split(' ').includes(SCOPE)) throw new Error('Google ドライブを使う許可が入っていません。もう一度ログインして、許可の欄にチェックを入れてください');
  ls.set(K_TOKEN, JSON.stringify({ access: p.get('access_token'), exp: Date.now() + ((+p.get('expires_in') || 3600) - 60) * 1000 }));
  const u = (await g('/about?fields=user(displayName,emailAddress)')).user || {};
  if (account()?.mail !== u.emailAddress) ls.del(K_ROOT);
  ls.set(K_ME, JSON.stringify({ name: u.displayName, mail: u.emailAddress }));
  return true;
}

async function g(path, { method = 'GET', body, headers = {}, raw = false } = {}) {
  const url = path.startsWith('http') ? path : API + path;
  for (let attempt = 0; attempt < 5; attempt++) {
    const tok = token();
    if (!tok) throw new NeedLogin(NAME);
    let r;
    try { r = await fetch(url, { method, body, headers: { Authorization: 'Bearer ' + tok, ...headers } }); } catch { throw offlineErr(); }
    if (r.ok) return raw ? r : r.status === 204 ? null : r.json();
    if (r.status === 401) { ls.del(K_TOKEN); throw new NeedLogin(NAME); }
    const er = (await r.json().catch(() => ({}))).error || {};
    const why = er.errors?.[0]?.reason || '';
    if (r.status === 429 || r.status >= 500 || /rateLimitExceeded/i.test(why)) { await sleep(Math.min(16, 2 ** attempt) * 1000); continue; }
    const e = new Error(why === 'storageQuotaExceeded' ? 'Google ドライブの空き容量が足りません' : er.message || `Google ドライブ エラー (${r.status})`);
    e.status = r.status; e.plain = !!er.message;
    throw e;
  }
  throw new Error('Google ドライブが混み合っています。しばらくしてから再度お試しください');
}

const q = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
const toEntry = (f) => ({ id: f.id, name: f.name, eTag: `${f.id}:${f.md5Checksum || ''}`, folder: f.mimeType === FOLDER, parents: f.parents || [] });
async function find(query) {
  const out = [];
  let page = '';
  do {
    const u = new URLSearchParams({ q: `${query} and trashed=false`, fields: `nextPageToken,files(${FIELDS})`, pageSize: '1000', orderBy: 'createdTime', ...(page ? { pageToken: page } : {}) });
    const j = await g('/files?' + u);
    out.push(...(j.files || []).map(toEntry));
    page = j.nextPageToken || '';
  } while (page);
  return out;
}
// 同じ名前が 2 つあるときは、先に作られた方だけを使う（どの端末でも同じ方になる）
async function listAll(_, folderId) {
  const seen = new Set();
  return (await find(`'${q(folderId)}' in parents`)).filter((f) => !seen.has(f.name) && seen.add(f.name));
}
const byName = (folderId, name) => find(`'${q(folderId)}' in parents and name='${q(name)}'`);
// 番号で 1 つ調べる。ない・ごみ箱の中なら null
async function alive(id) {
  try { const f = await g(`/files/${encodeURIComponent(id)}?fields=${FIELDS}`); return f.trashed ? null : toEntry(f); } catch (e) { if (e.status === 404) return null; throw e; }
}

const mkFolder = async (name, parent) => {
  const f = await g('/files?fields=id,name,webViewLink', { method: 'POST', headers: JSON_HDR, body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }) });
  return { id: f.id, name: f.name, webUrl: f.webViewLink || '' };
};

async function myRoot() {
  const kept = ls.get(K_ROOT);
  if (kept && await alive(kept)) return { driveId: '', id: kept };
  const hit = (await find(`name='${q(ROOT_NAME)}' and mimeType='${FOLDER}'`))[0] || await mkFolder(ROOT_NAME);
  ls.set(K_ROOT, hit.id);
  return { driveId: '', id: hit.id };
}

const createProjectFolder = (root, name) => mkFolder(name, root.id);

// 図面・扉・写真の 3 つのフォルダ。すでに現場のデータがあるのに見つからないときは、作らずに止める（2 つに分かれるのを防ぐ）
async function prepareFolders(_, folderId) {
  const files = await listAll('', folderId);
  const sub = {};
  for (const s of SUBS) {
    const hit = files.find((f) => f.folder && f.name === s);
    if (!hit && files.some((f) => f.name === 'project.json')) throw new Error(`Google ドライブの現場のフォルダに「${s}」が見つかりません。少し待ってから、もう一度お試しください`);
    sub[s] = (hit || await mkFolder(s, folderId)).id;
  }
  return sub;
}

// 現場 = project.json が入っているフォルダ
async function listProjects() {
  const files = await find("name='project.json'");
  if (!files.length) return [];
  const folders = new Map((await find(`mimeType='${FOLDER}'`)).map((f) => [f.id, f]));
  const ids = new Set(files.map((f) => f.parents[0]).filter((id) => folders.has(id)));
  return [...ids].map((id) => ({ name: folders.get(id).name, driveId: '', folderId: id, shared: false }));
}

// 現場のフォルダが見えているか。見えなければ同期を止める（この端末のデータは消さない）
function check(c, entries) {
  const ids = new Set(entries.map((f) => f.id));
  if (SUBS.every((s) => ids.has(c.sub[s]))) return;
  throw new Error('Google ドライブの現場のフォルダが見つかりません（フォルダを消した、または別のアカウントでログインしている）。この端末のデータは残っています');
}

const download = (_, item) => g(`/files/${encodeURIComponent(item.id)}?alt=media`, { raw: true });
async function downloadByName(_, folderId, name) {
  const f = (await byName(folderId, name))[0];
  if (!f) { const e = new Error('ファイルが見つかりません'); e.status = 404; throw e; }
  return download('', f);
}

const idOf = (etag) => String(etag || '').split(':')[0];
async function upload(_, folderId, name, body, type, known = {}) {
  // もうあるファイルは、番号で書き換える（一覧にまだ出ていなくても 2 つ目を作らない）
  const id = known.id || idOf(known.etag);
  if (id) {
    try {
      const f = await g(`${UP}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': type }, body });
      if (!f.trashed) return toEntry(f);
    } catch (e) { if (e.status !== 404) throw e; }
  }
  const meta = JSON.stringify({ name, parents: [folderId] });
  if (body.size > 4.5e6) {
    // 5MB を超えるものは、2 回に分けて送るきまり
    const r = await g(`${UP}/files?uploadType=resumable&fields=${FIELDS}`, { method: 'POST', headers: { ...JSON_HDR, 'X-Upload-Content-Type': type }, body: meta, raw: true });
    const to = r.headers.get('Location');
    if (!to) throw new Error('Google ドライブに送れませんでした');
    return toEntry(await g(to, { method: 'PUT', headers: { 'Content-Type': type }, body }));
  }
  const b = 'gate' + randStr(18);
  const mp = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: ${type}\r\n\r\n`, body, `\r\n--${b}--`]);
  return toEntry(await g(`${UP}/files?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: mp }));
}

// ごみ箱に入れる（まちがえて消しても、30 日はドライブのごみ箱から戻せる）
async function remove(_, folderId, names, etag) {
  const ids = new Set((await find(`'${q(folderId)}' in parents and (${names.map((n) => `name='${q(n)}'`).join(' or ')})`)).map((f) => f.id));
  if (idOf(etag)) ids.add(idOf(etag));
  for (const id of ids) {
    try { await g(`/files/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: JSON_HDR, body: '{"trashed":true}' }); } catch (e) { if (e.status !== 404) throw e; }
  }
}

const webUrl = async (_, folderId) => (await g(`/files/${encodeURIComponent(folderId)}?fields=webViewLink`).catch(() => ({}))).webViewLink || '';
// 一覧にないものが、本当に消されたか（作った直後は、一覧に出るのが遅れることがある）
const gone = async (c, etag) => !(await alive(idOf(etag)));

export default {
  id: 'google', name: NAME, canShare: false, loginLabel: 'Google アカウントでログイン',
  isConfigured, account, hasSession, login, handleRedirect, logout,
  myRoot, listProjects, listAll, download, downloadByName, upload, remove, createProjectFolder, prepareFolders, webUrl, check, gone,
};
