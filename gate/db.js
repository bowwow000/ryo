// IndexedDB の薄いラッパー（端末内にデータ・写真を保存）
//
// put / del … アプリからの変更。クラウドとの同期用に「未送信(_dirty)」の印を付け、
//             同期済みのデータを消したときは削除予定(tombstones)を記録する。
// putRaw / delRaw … 同期処理からの書き込み（印を付けない）。
// 同期の控え（_etag・_base・_blobDone、現場の cloud）は同期処理だけが書く。
// put では、画面が持っている古い写しではなく、いつも保存してある方の値を引き継ぐ。
import { PRACTICE } from './mode.js';

const DB_NAME = PRACTICE ? 'genba-pin-practice' : 'genba-pin';   // 練習は、置き場所ごと分ける（本物の現場には触れない）
const VERSION = 2;
const TRACKED = new Set(['projects', 'drawings', 'items', 'photos']);
let dbPromise;
const listeners = new Set();

export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = (name) => listeners.forEach((fn) => { try { fn(name); } catch (e) { console.error(e); } });

export function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, VERSION);
      req.onupgradeneeded = (e) => {
        const d = req.result;
        if (e.oldVersion < 1) {
          d.createObjectStore('projects', { keyPath: 'id' });
          const dr = d.createObjectStore('drawings', { keyPath: 'id' });
          dr.createIndex('projectId', 'projectId');
          const it = d.createObjectStore('items', { keyPath: 'id' });
          it.createIndex('projectId', 'projectId');
          it.createIndex('drawingId', 'drawingId');
          const ph = d.createObjectStore('photos', { keyPath: 'id' });
          ph.createIndex('itemId', 'itemId');
          ph.createIndex('projectId', 'projectId');
        }
        if (e.oldVersion < 2) {
          const tb = d.createObjectStore('tombstones', { keyPath: 'id' });
          tb.createIndex('projectId', 'projectId');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function req2p(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function store(name, mode = 'readonly') {
  const d = await open();
  return d.transaction(name, mode).objectStore(name);
}

async function write(names, fn) {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction(names, 'readwrite');
    fn(t);
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

function mark(name, obj) {
  if (TRACKED.has(name)) { obj._dirty = true; obj._mtime = Date.now(); }
  return obj;
}

export async function get(name, id) { return req2p((await store(name)).get(id)); }
export async function all(name) { return req2p((await store(name)).getAll()); }
export async function by(name, index, value) { return req2p((await store(name)).index(index).getAll(value)); }

const SYNC_KEYS = ['_etag', '_base', '_blobDone'];
// 1 つの取引の中で「保存してある控えを読む → 引き継いで書く」
function putKeep(t, name, obj) {
  const st = t.objectStore(name);
  mark(name, obj);
  if (!TRACKED.has(name)) { st.put(obj); return; }
  const r = st.get(obj.id);
  r.onsuccess = () => {
    const cur = r.result;
    for (const k of SYNC_KEYS) { if (cur && cur[k] !== undefined) obj[k] = cur[k]; else delete obj[k]; }
    if (name === 'projects' && cur?.cloud) obj.cloud = cur.cloud;
    st.put(obj);
  };
}
export async function put(name, obj) {
  await write(name, (t) => putKeep(t, name, obj));
  emit(name);
  return obj;
}
export async function putMany(name, objs) {
  await write(name, (t) => objs.forEach((o) => putKeep(t, name, o)));
  emit(name);
}
export async function del(name, id) {
  const rec = TRACKED.has(name) ? await get(name, id) : null;
  const names = rec?._etag ? [name, 'tombstones'] : [name];
  await write(names, (t) => {
    t.objectStore(name).delete(id);
    if (rec?._etag) t.objectStore('tombstones').put({ id, store: name, projectId: rec.projectId ?? rec.id, etag: rec._etag, at: Date.now() });
  });
  emit(name);
}

// 同期処理用: 保存してある今の値を読み、fn が返したものを書く（同じ取引の中なので、画面の入力と入れ違いにならない）。
// fn が null を返したら何もしない。'delete' を返したら消す。書いたもの（または null）を返す
export async function patchRaw(name, id, fn) {
  let out = null;
  await write(name, (t) => {
    const st = t.objectStore(name);
    const r = st.get(id);
    r.onsuccess = () => {
      const next = fn(r.result);
      if (next === 'delete') { st.delete(id); out = 'delete'; } else if (next) { st.put(next); out = next; }
    };
  });
  return out;
}
export async function putRaw(name, obj) { await write(name, (t) => t.objectStore(name).put(obj)); return obj; }
export async function delRaw(name, id) { await write(name, (t) => t.objectStore(name).delete(id)); }

// 練習用の置き場所を空にする。本物の置き場所では、何もせずに止まる
export async function clearPractice() {
  if (!PRACTICE) throw new Error('練習中ではありません');
  const names = ['projects', 'drawings', 'items', 'photos', 'tombstones'];
  await write(names, (t) => names.forEach((n) => t.objectStore(n).clear()));
}
