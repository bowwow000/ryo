// LOCKSMITHCAD 3D のオフライン対応。
//   プログラム: ネットにつながっていれば毎回最新を取りに行き、つながらないときだけ保存してあるものを使う
//   vendor/（形の計算部品など。大きい）: 番号（?v=）が同じなら保存してあるものを使い、毎回は取りに行かない
//   2D 版（../cad/）と共用のファイルもここに保存する。スケッチ画面（iframe）は ../cad/sw.js が受け持つ
const SCOPE = new URL(self.registration.scope).pathname, CAD = new URL('../cad/', self.registration.scope).pathname;
const CACHE = 'locksmithcad3d-' + SCOPE;
const SHELL = [
  './index.html', './fit.html', './notes.html', './style.css', './fit.css', './lesson.css', './manifest.webmanifest',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './js/app.js', './js/kernel.js', './js/regions.js', './js/text.js', './js/pivot.js', './js/view.js', './js/export.js', './js/case-data.js',
  './js/fit.js', './js/lesson.js', './js/help.js', './js/profile.js', './js/solid.js', './js/step.js',
  '../cad/logo.svg', '../cad/js/geom.js', '../cad/js/launch.js', '../cad/js/open-list.js', '../cad/js/model.js', '../cad/js/dxf.js', '../cad/js/esc-data.js', '../cad/js/strike-data.js', '../cad/js/case-tpl.js', '../cad/js/ribbon.js', '../cad/ribbon.css',
];
// 番号は index.html・app.js・text.js・fit.html と同じにする（ちがっても、次に開いたときに正しいものが入る）
const VENDOR = ['three.js?v=2', 'replicad.js?v=1.2.2', 'opencascade.js?v=1.2.1', 'opencascade.wasm?v=1.2.1', 'mplus1p-bold.ttf?v=1', 'manifold.js?v=4.0.0', 'manifold.wasm?v=4.0.0'].map((x) => './vendor/' + x);
const isVendor = (u) => u.pathname.startsWith(SCOPE + 'vendor/');
const keyOf = (u) => (isVendor(u) ? u.pathname + u.search : u.pathname === SCOPE ? SCOPE + 'index.html' : u.pathname);

async function putVendor(c, url, res) {   // 同じ部品の古い番号は消す
  await c.put(keyOf(url), res);
  for (const k of await c.keys()) { const q = new URL(k.url); if (q.pathname === url.pathname && q.search !== url.search) await c.delete(k); }
}
self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all([
      ...SHELL.map(async (u) => { const r = await fetch(u, { cache: 'no-cache' }); if (r.ok) await c.put(keyOf(new URL(u, location)), r); }),
      ...VENDOR.map(async (u) => { const q = new URL(u, location); if (await c.match(keyOf(q))) return; const r = await fetch(u); if (r.ok) await putVendor(c, q, r); }),
    ].map((p) => p.catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || !(url.pathname.startsWith(SCOPE) || url.pathname.startsWith(CAD))) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), key = keyOf(url);
    if (isVendor(url)) {
      const hit = await c.match(key); if (hit) return hit;
      try { const res = await fetch(req); if (res.ok && res.type === 'basic') { const copy = res.clone(); e.waitUntil(putVendor(c, url, copy).catch(() => {})); } return res; } catch { return (await c.match(req, { ignoreSearch: true })) || Response.error(); }
    }
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.status === 200 && res.type === 'basic') { const copy = res.clone(); e.waitUntil(c.put(key, copy).catch(() => {})); }
      return res;
    } catch { return (await c.match(key)) || Response.error(); }
  })());
});
