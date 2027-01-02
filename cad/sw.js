// LOCKSMITHCAD のオフライン対応。
// ネットにつながっていれば毎回最新を取りに行き（取れたものは保存）、つながらないときだけ保存してあるものを使う。
// 正式版（/cad/）と試し版（/preview/cad/）で保存場所を分ける
const CACHE = 'locksmithcad-' + new URL(self.registration.scope).pathname;
const SHELL = [
  './', './index.html', './notes.html', './style.css', './ribbon.css', './logo.svg', './manifest.webmanifest',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './js/geom.js', './js/launch.js', './js/model.js', './js/hatch.js', './js/sheet.js', './js/solver.js', './js/dxf.js', './js/print.js',
  './js/app.js', './js/tidy.js', './js/esc-data.js', './js/strike-data.js', './js/case-tpl.js', './js/device-data.js', './js/case-trim.js', './js/lock-read.js', './js/my-tpl.js', './js/templates.js', './js/compare.js', './js/recommend.js', './js/kokan-print.js', './js/kokan.js', './js/place.js', './js/place-side.js', './js/keito.js', './js/keito-my.js', './js/keito-in.js', './js/keito-ui.js', './js/keito-wire.js', './js/keito-dup.js', './js/keito-work.js', './js/group.js', './js/ribbon.js', './js/ctx-menu.js', './js/layer-sel.js', './js/open-list.js', './js/open-pic.js', './js/file-save.js', './js/esc-own.js', './js/lesson.js', './js/help.js', './js/panels.js', './js/images.js', './js/embed.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 3D 版の中のスケッチ画面が使う書体は、3D 版が保存したものを使う
  if (url.origin === location.origin && url.pathname.startsWith(new URL('../cad3d/vendor/', self.registration.scope).pathname)) { e.respondWith(fetch(req).catch(async () => (await caches.match(req, { ignoreSearch: true })) || Response.error())); return; }
  if (url.origin !== location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  // 画面そのもの（/cad/）は index.html の名前で、説明書・リリースノートなどはその名前で保存する
  const root = new URL(self.registration.scope).pathname, key = url.pathname === root ? root + 'index.html' : url.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const res = await fetch(req, { cache: 'no-cache' });
      if (res.status === 200 && res.type === 'basic') c.put(key, res.clone());
      return res;
    } catch {
      return (await c.match(key)) || (await c.match(req, { ignoreSearch: true })) || Response.error();
    }
  })());
});
