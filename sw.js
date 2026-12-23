// 有網路時抓最新版並存起來，沒網路或超過 4 秒沒回應時用上次的版本
const CACHE = 'cpc-v33';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'lib.js', 'data/stations.json', 'data/freeways.json', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const net = fetch(e.request).then(async r => {
    if (r.ok) await (await caches.open(CACHE)).put(e.request, r.clone());
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith((async () => {
    const slow = new Promise((_, no) => setTimeout(no, 4000));
    try { return await Promise.race([net, slow]); }
    catch { return (await caches.match(e.request, { ignoreSearch: true })) || net; }
  })());
});
