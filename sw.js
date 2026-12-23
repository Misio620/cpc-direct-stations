// 先用手機裡存好的版本立刻開啟；新版在背景整批下載完成後才換上，下次開啟生效
// CACHE 由 scripts/stamp.mjs 依檔案內容產生，不要手動修改
const CACHE = 'cpc-20f8723980';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'lib.js', 'data/stations.json', 'data/freeways.json', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cpc-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => (await (await caches.open(CACHE)).match(e.request, { ignoreSearch: true })) || fetch(e.request))());
});
