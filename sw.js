// 旧版の後始末用。
// LOCKSMITH GATE（旧名: 現場ピン）は /ryo/ 直下から /ryo/gate/ に移った。
// 直下で動いていた古いオフライン用の仕組み（Service Worker）がこのファイルを読みに来たら、
// 古いキャッシュを消して自分を外し、開いている画面を読み込み直す（→ 新しい案内ページ → gate/ へ）。
// 保存したデータ（現場・図面・写真）は消さない。
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('genba-pin-')) await caches.delete(k);
    await self.registration.unregister();
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
  })());
});
