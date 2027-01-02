'use strict';
// ============================================================
// 図面ファイルの保存・別名で保存・開く
//   Chrome・Edge: 選んだ場所のファイルを覚えて、2 回目からは同じファイルに上書きする（読み直したあとも。ブラウザが 1 度確認を出す）
//   ほかのブラウザ: ダウンロード。名前が初期値（図面1 など）のときは、先に名前を聞く
// ============================================================
const FILE_TYPES = (ext) => [{ description: 'LOCKSMITHCAD の図面', accept: { 'application/octet-stream': ext } }];
const isFirstName = (n) => /^(図面\d+|スケッチ)$/.test(n);
const safeName = (n) => n.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+|[. ]+$/g, '').trim() || '図面';
const baseName = (n) => n.replace(/\.[^.]+$/, '');
// タブごとの保存先。ブラウザの中（IndexedDB）に、名前と一緒に覚える。タブの名前が変わったら、その保存先は使わない
function fileDb(mode, fn) {
  return new Promise((ok) => {
    let r; try { r = indexedDB.open('locksmithcad-files', 1); } catch { ok(null); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onerror = () => ok(null);
    r.onsuccess = () => {
      const db = r.result, end = (v) => { db.close(); ok(v); };
      try { const t = db.transaction('files', mode), q = fn(t.objectStore('files')); t.oncomplete = () => end(q.result); t.onerror = t.onabort = () => end(null); } catch { end(null); }
    };
  });
}
function bindFile(h) { const t = tabs[tabIdx], v = { h, name: fileName }; t.file = v; fileDb('readwrite', (s) => s.put(v, t.id)); }
function unbindFile(t = tabs[tabIdx]) { if (!t) return; t.file = null; fileDb('readwrite', (s) => s.delete(t.id)); }
async function boundFile() {
  const t = tabs[tabIdx]; if (t.file === undefined) t.file = (await fileDb('readonly', (s) => s.get(t.id))) || null;
  return t.file && t.file.name === fileName ? t.file.h : null;
}
async function writeFile(h, text) {
  if (h.queryPermission && await h.queryPermission({ mode: 'readwrite' }) !== 'granted' && await h.requestPermission({ mode: 'readwrite' }) !== 'granted') return false;
  const w = await h.createWritable(); await w.write(text); await w.close(); return true;
}
const docText = async () => { await imgReady(); return imgDocText() || JSON.stringify(doc, null, 1); };   // 画像があれば中身も入れる
async function downloadDoc() {
  const name = safeName(fileName) + FILE_EXT, text = await docText(); noteFile(name, text);
  download(name, text, 'application/octet-stream');   // application/json だと .json を付け足すブラウザがある
  toast('保存しました（' + name + '）');
}
async function saveFile() {
  if (!window.showSaveFilePicker) { if (isFirstName(fileName)) return saveFileAs(); downloadDoc(); return; }
  const h = await boundFile(); if (!h) return saveFileAs();
  try {
    const text = await docText();
    if (await writeFile(h, text)) { toast('上書き保存しました（' + h.name + '）'); noteFile(h.name, text, h); } else toast('保存していません（ファイルへの書き込みが許可されませんでした）');
  } catch (e) {
    console.warn(e); if (e.name === 'NotFoundError') toast('前に保存したファイルが見つかりません。保存する所を選んでください'); return saveFileAs();
  }
}
let savePicking = false;
async function saveFileAs() {
  if (savePicking) return;
  const rename = (n) => { fileName = n; saveTabIndex(); renderTabs(); };
  if (!window.showSaveFilePicker) {
    const v = prompt('ファイルの名前', fileName); if (!v || !v.trim()) return;
    rename(safeName(v.trim().replace(/\.lsc2$/i, ''))); downloadDoc(); return;
  }
  savePicking = true;
  try {
    const h = await window.showSaveFilePicker({ suggestedName: safeName(fileName) + FILE_EXT, types: FILE_TYPES([FILE_EXT]) });
    const text = await docText();
    if (!await writeFile(h, text)) { toast('保存していません（ファイルへの書き込みが許可されませんでした）'); return; }
    rename(baseName(h.name)); bindFile(h); noteFile(h.name, text, h); toast('保存しました（' + h.name + '）。次からは「保存」で上書きします');
  } catch (e) {
    if (e.name === 'AbortError') return;   // やめた
    console.warn(e); downloadDoc();
  } finally { savePicking = false; }
}
// 「開く」: 小さい絵で選ぶ画面（open-list.js）を出す
const openFile = () => olOpen({ app: '2d', exts: /\.(lsc2|json|dxf|png|jpe?g|webp|gif|bmp)$/i, pic: picOfFile, open: onFileChosen, pick: pickOsFile, done: () => cv.focus() });
async function pickOsFile() {
  if (!window.showOpenFilePicker) { $('#file-open').value = ''; $('#file-open').click(); return; }
  try {
    const [h] = await window.showOpenFilePicker({ types: [{ description: '図面（.lsc2・.json）と DXF・画像', accept: { 'application/octet-stream': [FILE_EXT, '.dxf'], 'application/json': ['.json'], 'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp'] } }] });
    await onFileChosen(await h.getFile(), h);
  } catch (e) { if (e.name !== 'AbortError') { console.warn(e); $('#file-open').value = ''; $('#file-open').click(); } }
}
