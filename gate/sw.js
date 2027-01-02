// オフライン対応（アプリ本体をキャッシュ）
// 番号は app.js の APP_VER と同じ（tools/publish-gate.sh が写すので、ここは手で直さない）
const VERSION = '0.60.0';
// 旧版（/ryo/ 直下にあったころ）の genba-pin-* とは別の名前にする（同じサイトでキャッシュを共有するため）
const CACHE = `gate-${VERSION}`;
const SHELL = [
  './', './index.html', './styles.css', './app.js', './mode.js', './practice.js', './help.js', './db.js', './cloud.js', './cloud-common.js', './cloud-onedrive.js', './cloud-google.js', './cloud-dropbox.js', './report-pdf.js', './day-report.js', './swing.js', './goods.js', './goods-data.js', './keyboard.js', './manifest.webmanifest',
  './logo.png', './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
  './vendor/pdfjs/pdf.min.js', './vendor/pdfjs/pdf.worker.min.js',
];
// 日本語の PDF を読むための表（文字を埋め込んでいない図面用）。電波がなくても取り込めるように先に入れておく
const CMAPS = '78-EUC-H 78-EUC-V 78-H 78-RKSJ-H 78-RKSJ-V 78-V 78ms-RKSJ-H 78ms-RKSJ-V 83pv-RKSJ-H 90ms-RKSJ-H 90ms-RKSJ-V 90msp-RKSJ-H 90msp-RKSJ-V 90pv-RKSJ-H 90pv-RKSJ-V Add-H Add-RKSJ-H Add-RKSJ-V Add-V Adobe-Japan1-0 Adobe-Japan1-1 Adobe-Japan1-2 Adobe-Japan1-3 Adobe-Japan1-4 Adobe-Japan1-5 Adobe-Japan1-6 Adobe-Japan1-UCS2 EUC-H EUC-V Ext-H Ext-RKSJ-H Ext-RKSJ-V Ext-V H Hankaku Hiragana Katakana NWP-H NWP-V RKSJ-H RKSJ-V Roman UniJIS-UCS2-H UniJIS-UCS2-HW-H UniJIS-UCS2-HW-V UniJIS-UCS2-V UniJIS-UTF16-H UniJIS-UTF16-V UniJIS-UTF32-H UniJIS-UTF32-V UniJIS-UTF8-H UniJIS-UTF8-V UniJIS2004-UTF16-H UniJIS2004-UTF16-V UniJIS2004-UTF32-H UniJIS2004-UTF32-V UniJIS2004-UTF8-H UniJIS2004-UTF8-V UniJISPro-UCS2-HW-V UniJISPro-UCS2-V UniJISPro-UTF8-V UniJISX0213-UTF32-H UniJISX0213-UTF32-V UniJISX02132004-UTF32-H UniJISX02132004-UTF32-V V WP-Symbol'.split(' ').map((n) => `./vendor/pdfjs/cmaps/${n}.bcmap`);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...SHELL, ...CMAPS].map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('gate-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin !== location.origin) return;
  const base = new URL(self.registration.scope).pathname;
  if (!url.pathname.startsWith(base)) return; // gate/ の外（ほかのアプリ）は触らない
  const rel = url.pathname.slice(base.length);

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
