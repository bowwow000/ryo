// 現場をクラウドに保存して、ほかの端末と合わせる（同期）
//
// 保存先は 3 つ: OneDrive（cloud-onedrive.js）、Google ドライブ（cloud-google.js）、Dropbox（cloud-dropbox.js）。
// 現場ごとに、どれか 1 つにつなぐ（現場の cloud.provider）。どの保存先でも、下の形と合わせ方は同じ。
//
// 保存形式（1現場 = 1フォルダ）:
//   LOCKSMITH GATE/<現場名>/project.json
//                    drawings/<id>.json, <id>.jpg
//                    items/<id>.json
//                    photos/<id>.json, <id>.jpg
// 項目ごとにファイルを分けるので、複数人が別々の扉を同時に編集しても衝突しない。
// 同じ項目を 2 人が直したときは、欄ごとに合わせる（_base = 最後に保存先と同じだった中身と比べ、
// この端末で変えた欄はこの端末の値、ほかは保存先の値）。同じ欄を 2 人が変えたときは、あとから直した方（_mtime が新しい方）。
// 保存先から来た中身は、そのまま信用せずに clean() で形を確かめてから入れる。
import * as db from './db.js';
import { PRACTICE } from './mode.js';
import { SUBS } from './cloud-common.js';
import onedrive from './cloud-onedrive.js';
import google from './cloud-google.js';
import dropbox from './cloud-dropbox.js';

const ALL = [onedrive, google, dropbox];
// 使える保存先（アプリの登録が済んでいて、番号が入っているもの）
// 練習中は 1 つもないことにする（ログインも同期もしない）
export const providers = () => (PRACTICE ? [] : ALL.filter((x) => x.isConfigured()));
export const provider = (id) => ALL.find((x) => x.id === id) || null;
const of = (c) => { const x = provider(c?.provider); if (!x) throw new Error('この現場の保存先を使えません。アプリを新しくしてください'); return x; };

const BLOB_STORES = new Set(['drawings', 'photos']);
const LOCAL_KEYS = new Set(['blob', 'thumb', '_etag', '_dirty', '_blobDone', '_base', 'cloud']);

export const isConfigured = () => providers().length > 0;
export const hasSession = () => providers().some((x) => x.hasSession());
export const account = () => providers().map((x) => x.account()).find(Boolean) || null;
// ログイン画面から戻ってきたときの処理。戻りなら、その保存先を返す
export async function handleRedirect() {
  for (const x of providers()) if (await x.handleRedirect()) return x;
  return null;
}
export function logout(id) { provider(id).logout(); setStatus(id, 'off'); }

// ------------------------------------------------------------
// 保存先・バックアップから来た中身の確かめ（共有相手が細工したファイルを置いても、画面を壊されないように）
// ------------------------------------------------------------
const ID_OK = /^[A-Za-z0-9_.\-]{1,100}$/;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
// 使う商品（goods.js）。印（u）・品名・数がそろった形にする
const GOOD_LEN = { u: 40, id: 60, m: 60, n: 200, code: 60, bs: 20, col: 200 };
const goodsClean = (l) => l.filter((g) => g && typeof g === 'object' && typeof g.n === 'string' && g.n.trim()).slice(0, 200).map((g, i) => ({
  ...Object.fromEntries(Object.entries(GOOD_LEN).map(([k, n]) => [k, String(g[k] ?? '').slice(0, n)])), u: String(g.u || `g${i}`).slice(0, 40), k: Math.min(999, Math.max(1, Math.round(+g.k) || 1)),
}));
// 2 人が同じ扉の商品を直したとき: 品ごとに合わせる（同じ品を 2 人とも直したときだけ、あとから直した方）
export function goodsMerge(L, B, R, newerLocal) {
  const by = (l) => new Map((Array.isArray(l) ? l : []).map((g) => [g.u, g])), l = by(L), b = by(B), r = by(R), out = [];
  for (const u of new Set([...r.keys(), ...l.keys()])) {
    const a = J(l.get(u)), o = J(b.get(u)), c = J(r.get(u)), g = a === o ? r.get(u) : c === o || newerLocal ? l.get(u) : r.get(u);
    if (g) out.push(g);
  }
  return out;
}
// 履歴の、選ぶボタンの言葉（app.js の logLists）。「、」は区切りに使うので、言葉の中には入れない
export const wordList = (l) => [...new Set((Array.isArray(l) ? l : []).filter((x) => typeof x === 'string').map((x) => x.replace(/[、\n]/g, '・').trim().slice(0, 40)).filter(Boolean))].slice(0, 60);
export const wordsClean = (o) => Object.fromEntries(['door', 'dev', 'doorAct', 'devAct'].filter((k) => Array.isArray(o?.[k]?.w) && num(o[k].at)).map((k) => [k, { at: o[k].at, w: wordList(o[k].w) }]));
// 2 つの言葉の組を合わせる: 一覧ごとに、あとから直した方
export const wordsMerge = (a, b) => { const x = wordsClean(a), y = wordsClean(b); return wordsClean(Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((k) => [k, !x[k] || y[k]?.at > x[k].at ? y[k] : x[k]]))); };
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
  for (const k of ['createdAt', 'updatedAt', 'order', 'shotAt']) if (k in r && !num(r[k])) delete r[k];
  if (store === 'projects') {
    r.name = String(r.name ?? '').slice(0, 200) || '現場';
    if ('address' in r) r.address = String(r.address ?? '');
    if ('words' in r) r.words = wordsClean(r.words);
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
      // 2 か所め からの交換
      if (Array.isArray(r.more) && r.more.length) r.more = r.more.filter((x) => x && typeof x === 'object').slice(0, 20).map((x) => Object.fromEntries(['part', 'from', 'toMaker', 'toModel'].map((k) => [k, String(x[k] ?? '')]))); else delete r.more;
    } else delete r.log;
    if (r.type === 'memo' && r.dev) r.dev = 1; else delete r.dev;
    if (Array.isArray(r.doors)) r.doors = r.doors.filter((x) => typeof x === 'string' && ID_OK.test(x)).slice(0, 500); else delete r.doors;
    if (Array.isArray(r.goods)) r.goods = goodsClean(r.goods); else delete r.goods;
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
// この端末で直した loc と、保存先の remote（どちらも前回の同期のあとに変わっている）を合わせる。
// 返す rec は保存先に置く形。same =保存先の中身のままでよい（送らなくてよい）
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
    if (k === 'words') { out[k] = wordsMerge(remote[k], L[k]); if (J(out[k]) !== r) changed = true; continue; }
    if (k === 'goods' && r !== b) { out[k] = goodsMerge(L[k], base[k], remote[k], newerLocal); changed = true; continue; }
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

// 端末の現場を自分の保存先に入れて、同期を始める
export async function linkProject(pid, providerId) {
  const S = provider(providerId);
  const p = await db.get('projects', pid);
  const root = await S.myRoot();
  // 同じ現場がもう保存先にある（ほかの端末が先に保存した）ときは、2 つ目を作らずにそこへ合流する
  for (const d of await S.listAll(root.driveId, root.id)) {
    if (!d.folder) continue;
    let j = null;
    try { j = await (await S.downloadByName(root.driveId, d.id, 'project.json')).json(); } catch (e) { if (e.needLogin || e.offline) throw e; }
    if (j && j.id === pid) { await openCloudProject({ provider: S.id, name: d.name, driveId: root.driveId, folderId: d.id }); return 'joined'; }
  }
  const f = await S.createProjectFolder(root, safeName(p.name));
  const sub = await S.prepareFolders(root.driveId, f.id);
  p.cloud = { provider: S.id, driveId: root.driveId, folderId: f.id, sub, webUrl: f.webUrl || '' };
  await db.putRaw('projects', p);
  await markAllDirty(pid);
  await syncAll();
}

// 保存先にある現場の一覧（OneDrive は、共有されたものも）
export const listCloudProjects = async (id) => (await provider(id).listProjects()).map((x) => ({ ...x, provider: id }));

// 共有リンク（https://...）から現場フォルダを特定（OneDrive だけ）
export const resolveShareLink = async (url) => ({ ...(await onedrive.resolveShareLink(url)), provider: 'onedrive' });

// 保存先の現場フォルダをこの端末に取り込む（以後は自動同期）
export async function openCloudProject(entry) {
  const S = provider(entry.provider);
  const files = await S.listAll(entry.driveId, entry.folderId);
  const pj = files.find((f) => f.name === 'project.json');
  if (!pj) throw new Error('このフォルダは「LOCKSMITH GATE」の現場ではありません');
  const remote = clean('projects', await (await S.download(entry.driveId, pj)).json().catch(() => null));
  if (!remote) throw new Error('このフォルダの現場のデータを読めませんでした');
  const existing = await db.get('projects', remote.id);
  if (existing?.cloud && existing.cloud.folderId !== entry.folderId) {
    // そのまま開くと、今のフォルダにだけある扉・写真がこの端末から消えてしまうので、開かない
    const other = provider(existing.cloud.provider)?.name || 'クラウド';
    throw new Error(`「${existing.name}」は、もう ${other} の別のフォルダとつながっています。${other === S.name ? `${other} に同じ現場のフォルダが 2 つあります（選んだのは「${entry.name}」）。使わない方のフォルダを ${other} で消してください` : `${S.name} の方につなぎ替えるときは、先に現場の「⋯」→「現場を削除」で、この端末から外してください`}`);
  }
  const sub = await S.prepareFolders(entry.driveId, entry.folderId);
  const webUrl = await S.webUrl(entry.driveId, entry.folderId);
  const cloud = { provider: S.id, driveId: entry.driveId, folderId: entry.folderId, sub, webUrl };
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
const statuses = Object.fromEntries(ALL.map((x) => [x.id, { state: 'off', at: 0, msg: '' }]));
export const status = (id) => statuses[id];
function setStatus(id, state, msg = '') {
  Object.assign(statuses[id], { state, msg }, state === 'ok' ? { at: Date.now() } : {});
  statusListeners.forEach((fn) => { try { fn(id); } catch (e) { console.error(e); } });
}
export function onStatus(fn) { statusListeners.add(fn); return () => statusListeners.delete(fn); }

const changeListeners = new Set();
export function onRemoteChange(fn) { changeListeners.add(fn); return () => changeListeners.delete(fn); }

// この端末から外した現場。外す前に始まっていた同期が、外したあとに現場を作り直したり、保存先から消したりしないための控え（外すたびに数が増える）
const dropped = new Map();
export function dropProject(pid) { dropped.set(pid, (dropped.get(pid) || 0) + 1); }
// まだ保存先に送っていない変更の数
export async function unsent(pid) {
  let n = (await db.by('tombstones', 'projectId', pid)).length;
  for (const s of SUBS) n += (await db.by(s, 'projectId', pid)).filter((r) => r._dirty).length;
  return n;
}

async function syncProject(pid) {
  const gen = dropped.get(pid), gone = () => dropped.get(pid) !== gen;
  let p = await db.get('projects', pid);
  const c = p?.cloud;
  if (!c) return false;
  const S = of(c);
  let changed = false;

  // 1) 削除の反映
  for (const t of await db.by('tombstones', 'projectId', pid)) {
    const folder = c.sub[t.store];
    if (folder) {
      const files = [t.id + '.json'];
      if (BLOB_STORES.has(t.store)) { files.push(t.id + '.jpg'); if (t.store === 'photos') files.push(t.id + '.t.jpg'); }
      await S.remove(c.driveId, folder, files, t.etag);
    }
    await db.delRaw('tombstones', t.id);
  }

  // 前の版で同期したデータには「比べる元（_base）」がない。未送信でなければ保存先と同じ中身なので、今の中身を控えにする
  for (const s of ['projects', ...SUBS]) {
    const rows = s === 'projects' ? [p] : await db.by(s, 'projectId', pid);
    for (const r of rows) {
      if (r._etag && !r._dirty && !r._base) await db.patchRaw(s, r.id, (cur) => (cur && cur._etag && !cur._dirty && !cur._base ? { ...cur, _base: J(toRemote(cur)) } : null));
    }
  }

  // 2)保存先の今の一覧（送る前に見て、ほかの人の変更を上書きしないようにする）
  const names = { projects: new Map((await S.listAll(c.driveId, c.folderId)).map((f) => [f.name, f])) };
  // 保存先のフォルダごと見えなくなっているとき（消した・別のアカウントでログインした）は、ここで止める。
  // 止めないと「中身が全部消された」と見て、この端末からも消してしまう
  if (S.check) S.check(c, [...names.projects.values()]);
  for (const s of SUBS) names[s] = new Map((await S.listAll(c.driveId, c.sub[s])).map((f) => [f.name, f]));
  const folderOf = (s) => (s === 'projects' ? c.folderId : c.sub[s]);
  const fileOf = (s, id) => (s === 'projects' ? 'project.json' : id + '.json');

  // 保存先の中身をこの端末に入れる。入れたら true。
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
        thumb = tf ? new Blob([await (await S.download(c.driveId, tf)).blob()], { type: 'image/jpeg' }) : await remoteThumb(S, c.driveId, bf);
      } else {
        blob = new Blob([await (await S.download(c.driveId, bf)).blob()], { type: 'image/jpeg' });
        thumb = await thumbMaker(blob, 480);
      }
    }
    return !!(await db.patchRaw(s, id, (cur) => {
      if (gone()) return null;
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
    if (!rec?._dirty || gone()) return;
    const folder = folderOf(s), name = fileOf(s, id);
    const f = names[s].get(name);
    let body = toRemote(rec), merged = false;
    if (f && f.eTag !== rec._etag) {
      // 前に同期したあとで、ほかの人も同じものを直している → 合わせる
      const remote = clean(s, await (await S.download(c.driveId, f)).json().catch(() => null), id, s === 'projects' ? undefined : pid);
      if (remote) {
        const m = merge(rec, remote);
        if (m.same) { if (await applyRemote(s, id, remote, f, rec._mtime)) changed = true; return; }
        body = m.rec; merged = J(body) !== J(toRemote(rec));
      }
    }
    if (BLOB_STORES.has(s) && rec.blob) {
      // 画像は、保存先にまだないときだけ送る（もうある元の写真を上書きしない）
      if (!names[s].has(id + '.jpg')) await S.upload(c.driveId, folder, id + '.jpg', rec.blob, 'image/jpeg');
      // 写真は小さい見本も置く（ほかの端末は、まず見本だけを取ってくる）
      if (s === 'photos' && rec.thumb && !names[s].has(id + '.t.jpg')) await S.upload(c.driveId, folder, id + '.t.jpg', rec.thumb, 'image/jpeg');
    }
    const res = await S.upload(c.driveId, folder, name, new Blob([J(body)], { type: 'application/json' }), 'application/json', { id: f?.id, etag: rec._etag });
    names[s].set(name, { ...(f || {}), id: res.id, name, eTag: res.eTag });
    const kept = await db.patchRaw(s, id, (cur) => {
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
    // 送っている間に、この端末で消された: 保存先に置いたばかりのものも消す（置いたままだと、次の同期で戻ってきてしまう）
    if (!kept) {
      if (gone()) return;   // 消したのではなく、この端末から外しただけ。保存先のものは残す
      await db.putRaw('tombstones', { id, store: s, projectId: pid, etag: res.eTag, at: Date.now() }); again = true; return;
    }
    if (merged) changed = true;
  };
  await send('projects', pid);
  for (const s of SUBS) {
    for (const r of await db.by(s, 'projectId', pid)) if (r._dirty) await send(s, r.id);
  }

  // 4) 他の人の変更を受信
  const recv = async (s, id, loc) => {
    if (gone()) return;
    const f = names[s].get(fileOf(s, id));
    if (!f || (loc && (loc._etag === f.eTag || loc._dirty))) return;
    const remote = clean(s, await (await S.download(c.driveId, f)).json().catch(() => null), id, s === 'projects' ? undefined : pid);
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
        if (S.gone && !(await S.gone(c, loc._etag))) continue;   // 一覧にまだ出ていないだけ（Google ドライブ）
        if (await db.patchRaw(s, loc.id, (cur) => (cur && cur._etag && !cur._dirty ? 'delete' : null))) changed = true;
      }
    }
  }
  return changed;
}

// 前の写真（見本を置いていない）は、保存先の縮小画像を使う。取れなければ元の写真から作る
async function remoteThumb(S, driveId, item) {
  const b = S.thumb ? await S.thumb(driveId, item) : null;
  if (b) return new Blob([b], { type: 'image/jpeg' });
  return thumbMaker(new Blob([await (await S.download(driveId, item)).blob()], { type: 'image/jpeg' }), 360);
}

// 元の写真を保存先から取ってきて、この端末に入れる（なければ null。電波がないときは例外）
export async function fetchFull(ph) {
  if (ph.blob) return ph.blob;
  const p = await db.get('projects', ph.projectId), c = p?.cloud; if (!c?.sub?.photos) return null;
  const r = await of(c).downloadByName(c.driveId, c.sub.photos, ph.id + '.jpg');
  const blob = new Blob([await r.blob()], { type: 'image/jpeg' });
  await db.patchRaw('photos', ph.id, (cur) => (cur ? { ...cur, blob } : null));
  ph.blob = blob;
  return blob;
}

// この端末の元の写真を消して、容量を空ける（保存先に送り終えたものだけ。見本は残す）。消した枚数を返す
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
  for (const x of providers()) if (!x.hasSession() && x.account() && statuses[x.id].state !== 'login') setStatus(x.id, 'login');
  if (!hasSession()) return Promise.resolve(false);
  if (running) { again = true; return running; }
  running = (async () => {
    let changed = false;
    do {
      again = false;
      for (const x of providers()) if (x.hasSession() && await syncProvider(x)) changed = true;
    } while (again);
    if (changed) changeListeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    return changed;
  })().finally(() => { running = null; });
  return running;
}

// 1 つの保存先につないだ現場を、順に同期する。ほかの保存先の不調には影響されない
async function syncProvider(x) {
  let changed = false;
  setStatus(x.id, 'syncing');
  try {
    const projects = (await db.all('projects')).filter((p) => p.cloud?.provider === x.id);
    const errors = [];
    for (const p of projects) {
      try {
        if (await syncProject(p.id)) changed = true;
      } catch (e) {
        if (e.needLogin || e.offline) throw e;
        console.error(e);
        errors.push(`${p.name}: ${e.status === 403 && !e.plain ? '書き込み権限がありません' : e.message}`);
      }
    }
    setStatus(x.id, errors.length ? 'error' : 'ok', errors.join(' / '));
  } catch (e) {
    console.warn(e);
    setStatus(x.id, e.needLogin ? 'login' : e.offline ? 'offline' : 'error', e.message);
  }
  return changed;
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
  for (const x of providers()) {
    if (x.hasSession()) setStatus(x.id, 'idle');
    else if (x.account()) setStatus(x.id, 'login');
  }
}
