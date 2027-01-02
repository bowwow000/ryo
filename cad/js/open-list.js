'use strict';
// ============================================================
// 「開く」の画面（2D・3D で共用）: 保存データを小さい絵で見て選ぶ
//   最近使ったもの = 保存した・開いたデータ。このブラウザの中（IndexedDB）に絵と一緒に覚える
//     h    = ファイルそのもの（2D の Chrome・Edge）。開くと「保存」で同じファイルに上書きできる
//     text = 中身の控え（ダウンロードで保存するとき。元のファイルは、ブラウザからは開き直せないため）
//   フォルダ = 選んだフォルダの中を並べる。絵は中身から作るので、前に保存したデータにも出る。作った絵は覚えておく
//   cfg = { app: '2d'|'3d', exts: 並べるファイル, pic: async (file) => 絵の URL か null, open: (file, h), pick: 端末の画面で選ぶ, done: 閉じたあと }
// ============================================================
const OL_MAX = 24, OL_BIG = 2e7, OL_SHOW = 300, OL_W = 320, OL_H = 240;   // 最近の数、控えの大きさの上限（文字）、フォルダで一度に並べる数、絵の大きさ
const OL_URL = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const olPicOk = (u) => typeof u === 'string' && u.length < 4e5 && OL_URL.test(u);
function olDb(store, mode, fn) {   // できなければ null（絵や一覧が残らないだけで、開く・保存はできる）
  return new Promise((ok) => {
    let r; try { r = indexedDB.open(location.pathname.includes('/preview/') ? 'locksmithcad-preview-open' : 'locksmithcad-open', 1); } catch { ok(null); return; }
    r.onupgradeneeded = () => { for (const s of ['2d', '3d']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('pics'); r.result.createObjectStore('dirs'); };
    r.onerror = r.onblocked = () => ok(null);
    r.onsuccess = () => {
      const db = r.result, end = (v) => { db.close(); ok(v); };
      try { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = () => end(q ? q.result : null); t.onerror = t.onabort = () => end(null); } catch { end(null); }
    };
  });
}
// 最近使ったものに足す。e = { name 拡張子つき, pic, h か text, key 控えの見分け（同じなら入れ替える） }
let olLast = Promise.resolve();
function olNote(app, e) {
  return (olLast = olLast.then(async () => {
    if (!e.h && !(e.text && e.text.length <= OL_BIG)) return;
    const l = (await olDb(app, 'readonly', (s) => s.getAll())) || [], gone = [], rest = [];
    for (const x of l) (await (e.h ? x.h && e.h.isSameEntry(x.h) : !x.h && x.key === e.key) ? gone : rest).push(x);
    gone.push(...rest.sort((a, b) => b.at - a.at).slice(OL_MAX - 1));
    await olDb(app, 'readwrite', (s) => { for (const x of gone) s.delete(x.id); return s.put({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), at: Date.now(), ...e }); });
  }).catch((er) => console.warn(er)));
}
// フォルダの中身。Chrome・Edge は選んだフォルダ（次も使える）、ほかは選んだときのファイルの一覧から組み立てる
const olDir = (h) => ({ name: h.name, h, async list() {
  const dirs = [], files = []; for await (const x of h.values()) if (x.name[0] !== '.') (x.kind === 'directory' ? dirs : files).push(x.kind === 'directory' ? olDir(x) : { name: x.name, h: x, file: () => x.getFile() });
  return { dirs, files };
} });
function olTree(list) {
  const node = (name) => { const o = { name, dirs: [], files: [], list: async () => o }; return o; }, root = node('');
  for (const f of list) { const p = (f.webkitRelativePath || f.name).split('/'); let n = root; if (p.some((x) => x[0] === '.')) continue; for (const d of p.slice(0, -1)) { let c = n.dirs.find((x) => x.name === d); if (!c) n.dirs.push(c = node(d)); n = c; } n.files.push({ name: f.name, file: async () => f }); }
  return root.dirs[0] || root;
}
const OL_TOUCH = /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const olCanDir = () => !!window.showDirectoryPicker || (!OL_TOUCH && 'webkitdirectory' in HTMLInputElement.prototype);

function olOpen(cfg) {
  if (document.querySelector('dialog.ol')) return;
  const dlg = document.createElement('dialog'), E = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text !== undefined) x.textContent = text; if (tag === 'button') x.type = 'button'; return x; };
  dlg.className = 'ol'; dlg.setAttribute('aria-label', '開く');
  dlg.innerHTML = `<div class="ol-top"><h3>開く</h3><input type="search" placeholder="名前で絞り込む" aria-label="名前で絞り込む" autocomplete="off"><button type="button" class="ol-x" aria-label="閉じる" title="閉じる">×</button></div>
    <div class="ol-btns"><button type="button" class="ol-pick" autofocus>ファイルを選ぶ…</button>${olCanDir() ? '<button type="button" class="ol-dir">フォルダを選ぶ…</button>' : ''}<span class="ol-msg" role="status"></span></div>
    <div class="ol-body"><section class="ol-rec"></section><section class="ol-fol"></section></div>`;
  const q = (s) => dlg.querySelector(s), body = q('.ol-body'), rec = q('.ol-rec'), fol = q('.ol-fol'), find = q('input'), say = (s) => { q('.ol-msg').textContent = s; };
  let open = true, recents = [], trail = [], inside = null, turn = 0;
  const fits = (n) => n.toLowerCase().includes(find.value.trim().toLowerCase());
  const day = (t) => new Date(t).toLocaleString('ja-JP', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  // ---------- 絵: 見えている所から 1 枚ずつ作る ----------
  const jobs = new Map(), wait = []; let busy = false;
  const see = new IntersectionObserver((l) => { for (const x of l) { const i = wait.indexOf(x.target); if (x.isIntersecting && i < 0 && jobs.has(x.target)) wait.push(x.target); else if (!x.isIntersecting && i >= 0) wait.splice(i, 1); } work(); }, { root: body, rootMargin: '80px' });
  const put = (box, u) => { box.textContent = ''; if (olPicOk(u)) { const m = E('img'); m.alt = ''; m.src = u; box.append(m); } else box.append(E('span', '', '絵なし')); };
  async function work() {
    if (busy) return; busy = true;
    while (open && wait.length) {
      const box = wait.shift(), f = jobs.get(box); jobs.delete(box); see.unobserve(box); if (!f || !box.isConnected) continue;
      const k = `1|${cfg.app}|${f.name}|${f.size}|${f.lastModified}`; let u = await olDb('pics', 'readonly', (s) => s.get(k));
      if (typeof u !== 'string') { try { u = (await cfg.pic(f)) || ''; await olDb('pics', 'readwrite', (s) => s.put(u, k)); } catch (e) { console.warn(f.name, e); u = ''; } await new Promise((r) => setTimeout(r)); }   // 続けて作っても、画面が固まらないように間を空ける
      put(box, u);
    }
    busy = false;
  }
  // ---------- 1 枚のカード ----------
  function card(name, sub, act, { pic, file, dir, drop } = {}) {
    const c = E('div', 'ol-card' + (dir ? ' dir' : '')), b = E('button', 'ol-go'), box = E('span', 'ol-pic'); b.title = name; b.addEventListener('click', act);
    if (dir) box.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5V19h18V8.5h-9l-2-2z"/></svg>'; else if (file) { box.append(E('span', '', '…')); jobs.set(box, file); see.observe(box); } else put(box, pic);
    b.append(box, E('span', 'ol-name', name)); if (sub) b.append(E('span', 'ol-sub', sub)); c.append(b);
    if (drop) { const x = E('button', 'ol-del', '×'); x.title = '一覧から外す（ファイルは消えません）'; x.setAttribute('aria-label', `${name} を一覧から外す`); x.addEventListener('click', drop); c.append(x); }
    return c;
  }
  const close = () => dlg.close();
  async function go(get, h) {   // 読めてから閉じる（読めないときは、この画面に理由を出す）
    let f; try { if (h?.queryPermission && await h.queryPermission({ mode: 'read' }) !== 'granted' && await h.requestPermission({ mode: 'read' }) !== 'granted') { say('ファイルを読む許可がありません'); return; } f = await get(); }
    catch (e) { console.warn(e); say(e.name === 'NotFoundError' ? 'ファイルが見つかりません（移動したか、名前が変わったか、消されています）' : 'ファイルを読めませんでした'); return; }
    close(); await cfg.open(f, h);
  }
  function drawRec() {
    const l = recents.filter((x) => fits(x.name)); rec.textContent = ''; rec.append(E('h4', '', '最近使ったもの'));
    if (!l.length) { rec.append(E('p', 'ol-note', recents.length ? '名前が合うものはありません' : '保存したり開いたりしたデータが、ここに絵で並びます。')); return; }
    const g = E('div', 'ol-grid'); rec.append(g);
    for (const x of l) g.append(card(x.name, day(x.at), () => go(x.h ? () => x.h.getFile() : async () => new File([x.text], x.name), x.h), { pic: x.pic, drop: async () => { await olDb(cfg.app, 'readwrite', (s) => s.delete(x.id)); recents = recents.filter((y) => y !== x); drawRec(); } }));
    if (l.some((x) => !x.h)) rec.append(E('p', 'ol-note', 'このブラウザに残っている控えを開きます。保存したあとに、別のパソコンなどで直したファイルは「ファイルを選ぶ」から開いてください。'));
  }
  // ---------- フォルダ ----------
  function drawFol() {
    fol.textContent = ''; for (const b of [...jobs.keys()]) if (!b.isConnected) { jobs.delete(b); see.unobserve(b); }
    if (!olCanDir()) return; const h4 = E('h4'); fol.append(h4);
    if (!trail.length) { h4.textContent = 'フォルダ'; fol.append(E('p', 'ol-note', '「フォルダを選ぶ」で、フォルダの中のデータが絵で並びます（前に保存したデータも）。「ダウンロード」「ドキュメント」「デスクトップ」そのものは選べないことがあります。そのときは、中に作ったフォルダを選んでください。')); return; }
    trail.forEach((d, i) => { if (i) h4.append(' › '); if (i === trail.length - 1) h4.append(d.name); else { const b = E('button', 'ol-up', d.name); b.addEventListener('click', () => walk(trail.slice(0, i + 1))); h4.append(b); } });
    if (!inside) { const b = E('button', 'ol-show', 'このフォルダの中を表示'); b.addEventListener('click', async () => { try { if (await trail[0].h.requestPermission({ mode: 'read' }) === 'granted') walk(trail); } catch (e) { console.warn(e); } }); fol.append(b); return; }
    const dirs = inside.dirs.filter((d) => fits(d.name)), fs = inside.files.filter((f) => fits(f.name)), g = E('div', 'ol-grid');
    if (!dirs.length && !fs.length) { fol.append(E('p', 'ol-note', inside.dirs.length || inside.files.length ? '名前が合うものはありません' : 'このフォルダには、開けるデータがありません')); return; }
    for (const d of dirs) g.append(card(d.name, '', () => walk([...trail, d]), { dir: true }));
    for (const f of fs.slice(0, OL_SHOW)) g.append(card(f.name, day(f.f.lastModified), () => go(f.file, f.h), { file: f.f }));
    fol.append(g); if (fs.length > OL_SHOW) fol.append(E('p', 'ol-note', `ほかに ${fs.length - OL_SHOW} 個あります。名前で絞り込むと出ます`));
  }
  async function walk(t) {
    const me = ++turn; say('フォルダを読んでいます…');
    try {
      const r = await t.at(-1).list(), files = (await Promise.all(r.files.filter((f) => cfg.exts.test(f.name)).map(async (f) => { try { return { ...f, f: await f.file() }; } catch { return null; } }))).filter(Boolean);
      if (!open || me !== turn) return; trail = t; inside = { dirs: r.dirs.sort((a, b) => a.name.localeCompare(b.name, 'ja')), files: files.sort((a, b) => b.f.lastModified - a.f.lastModified) }; say('');
      if (t[0].h) olDb('dirs', 'readwrite', (s) => s.put(t.map((d) => d.h), cfg.app));
    } catch (e) { if (!open || me !== turn) return; console.warn(e); say('フォルダを読めませんでした（移動したか、消されています）'); trail = []; inside = null; olDb('dirs', 'readwrite', (s) => s.delete(cfg.app)); }
    drawFol();
  }
  async function pickDir() {
    if (!window.showDirectoryPicker) { const i = E('input'); i.type = 'file'; i.webkitdirectory = true; i.addEventListener('change', () => { if (i.files.length) show([olTree(i.files)]); }); i.click(); return; }
    try { await show([olDir(await window.showDirectoryPicker({ id: 'lsc' + cfg.app, mode: 'read' }))]); } catch (e) { if (e.name !== 'AbortError') { console.warn(e); say('フォルダを開けませんでした'); } }
  }
  const show = async (t) => { await walk(t); fol.scrollIntoView({ block: 'start' }); };

  q('.ol-x').addEventListener('click', close); q('.ol-pick').addEventListener('click', () => { close(); cfg.pick(); }); q('.ol-dir')?.addEventListener('click', pickDir);
  find.addEventListener('input', () => { drawRec(); drawFol(); });
  // 後ろの図面に、キー・貼り付け・ファイルのドロップが届かないように
  for (const k of ['keydown', 'keyup', 'paste', 'wheel']) dlg.addEventListener(k, (e) => { e.stopPropagation(); if (k === 'keydown' && (e.ctrlKey || e.metaKey) && /^[osp]$/i.test(e.key)) e.preventDefault(); });
  for (const k of ['dragover', 'drop']) dlg.addEventListener(k, (e) => { e.preventDefault(); e.stopPropagation(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  dlg.addEventListener('close', () => { open = false; see.disconnect(); dlg.remove(); cfg.done?.(); });
  document.body.append(dlg); dlg.showModal();
  (async () => {
    await olLast; recents = ((await olDb(cfg.app, 'readonly', (s) => s.getAll())) || []).sort((a, b) => b.at - a.at); if (!open) return; drawRec(); drawFol();
    const n = await olDb('pics', 'readonly', (s) => s.count()); if (n > 2000) await olDb('pics', 'readwrite', (s) => s.clear());
    const hs = window.showDirectoryPicker && await olDb('dirs', 'readonly', (s) => s.get(cfg.app)); if (!open || turn || !Array.isArray(hs) || !hs.length) return;
    trail = hs.map(olDir); let ok = false; try { ok = !hs[0].queryPermission || await hs[0].queryPermission({ mode: 'read' }) === 'granted'; } catch { /* */ }
    if (turn || !open) return; if (ok) walk(trail); else drawFol();
  })();
}
