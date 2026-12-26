// オフライン対応（アプリ本体をキャッシュ）
const VERSION = 'v11';
const CACHE = `genba-pin-${VERSION}`;
const SHELL = [
  './', './index.html', './styles.css', './app.js', './db.js', './cloud.js', './report-pdf.js', './manifest.webmanifest',
  './logo.png', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './vendor/pdfjs/pdf.min.js', './vendor/pdfjs/pdf.worker.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('genba-pin-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin !== location.origin) return;
  // LOCKSMITHCAD（cad/・cad3d/・試し版の preview/）とパチパチブロック（pachi/）は別アプリなので対象外。
  // 入れてしまうと、別アプリを開いたときにLOCKSMITH GATE の画面を返してしまう
  const rel = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (/^(cad|cad3d|pachi|preview)(\/|$)/.test(rel)) return;

  // アプリ本体: キャッシュを即返しつつ裏で更新（stale-while-revalidate）
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // 画面の移動はアプリ本体を返す。ただし説明書の PDF などファイルを開くときはそのファイル
      const key = req.mode === 'navigate' && !/\.[a-z0-9]+$/i.test(rel) ? './index.html' : req;
      const hit = await c.match(key);
      const net = fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') c.put(key, res.clone());
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
