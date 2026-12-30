'use strict';
// インストールしたアプリの起動の知らせ（launchQueue）を、2D・3D の正しい方の画面へ渡す。
// 2D と 3D は行き来しても窓の上に場所の帯が出ないように、manifest の scope を同じ（../cad = /cad/ と /cad3d/ の両方）にしてある。
// そのため、3D のアプリの窓が 2D の画面を出しているときに、3D のアイコンや .lsc3 が押されると、知らせは 2D の画面に届く（逆も同じ）。
// そのときは、ファイルをいったんブラウザの中に置いて、もう一方の画面へ移り、着いた画面が受け取る。
const HAND_DB = location.pathname.includes('/preview/') ? 'locksmithcad-preview-launch' : 'locksmithcad-launch';
function handStore(run) {
  return new Promise((ok, ng) => {
    const r = indexedDB.open(HAND_DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onerror = () => ng(r.error);
    r.onsuccess = () => { const db = r.result, t = db.transaction('files', 'readwrite'), q = run(t.objectStore('files')); t.oncomplete = () => { db.close(); ok(q.result); }; t.onabort = () => { db.close(); ng(t.error); }; };
  });
}
// 知らせが to（'../cad3d/' など）あてなら、ファイルを置いて leave() で移る。自分あてなら false
async function launchPass(q, to, leave) {
  if (EDITION && to !== './') return false;   // 片方だけの一式（geom.js の EDITION）には、渡す先がない
  const path = new URL(to, location.href).pathname;
  if (!q.targetURL || new URL(q.targetURL).pathname !== path) return false;
  const files = [];
  for (const h of q.files || []) files.push({ file: await h.getFile(), h });
  if (files.length) await handStore((s) => s.put({ at: Date.now(), files }, path));
  leave(files.length); return true;
}
// もう一方の画面が置いたファイルを受け取る（1 分より前のものは捨てる）
async function launchTake() {
  const path = new URL('./', location.href).pathname; let d;
  await handStore((s) => { const g = s.get(path); g.onsuccess = () => { d = g.result; }; return s.delete(path); });
  return d && Date.now() - d.at < 60000 ? d.files : [];
}
