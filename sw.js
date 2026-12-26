/* 把整個 App 存在手機裡：打開時直接用存好的，不等網路。
   改了任何檔案都要換 VERSION，手機下次打開會在背景抓新版，再下一次打開就是新的。 */
const VERSION = '2026-12-26b';
const CACHE = 'toeic-' + VERSION;
const FILES = ['./', 'app.js', 'data.js', 'manifest.webmanifest', 'fonts/manrope.woff2', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  // 全部抓到才算裝好；少一個就保留舊版
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('toeic-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !r.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(r.mode === 'navigate' ? './' : r, { ignoreSearch: true, ignoreVary: true });
    return hit || fetch(r);
  })());
});
