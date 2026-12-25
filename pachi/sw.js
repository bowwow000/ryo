// オフライン対応: つながっていれば最新を取りに行き、つながらないときだけ保存してあるものを使う
const SCOPE = new URL(self.registration.scope).pathname, CACHE = 'pachi-' + SCOPE;
const SHELL = ['./index.html', './style.css', './manifest.webmanifest', './icons/icon.svg', './icons/icon-192.png', './js/app.js', './js/core.js', './js/guide.js', './js/parts.js', './js/samples.js', './js/sound.js', './vendor/three.js'];
const keyOf = (u) => (u.pathname === SCOPE ? SCOPE + 'index.html' : u.pathname);
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url); if (e.request.method !== 'GET' || url.origin !== location.origin || !url.pathname.startsWith(SCOPE)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.status === 200 && r.type === 'basic') e.waitUntil(c.put(keyOf(url), r.clone()).catch(() => {})); return r; } catch { return (await c.match(keyOf(url))) || Response.error(); }
  })());
});
