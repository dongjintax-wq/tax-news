// 인터넷이 되면 항상 최신을, 안 되면 마지막으로 본 화면을 보여줍니다.
const CACHE = 'taxnews-v1';
const SHELL = ['./', 'app.js', 'style.css', 'icon.svg', 'icon-192.png', 'manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('taxnews-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function respond(request) {
  const url = new URL(request.url);
  const wantsCached = url.searchParams.has('cached');
  const key = url.origin + url.pathname;
  const cache = await caches.open(CACHE);
  if (wantsCached) {
    const hit = await cache.match(key);
    if (hit) return hit;
  }
  try {
    const res = await fetch(request);
    if (res.ok) await cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}
self.addEventListener('fetch', (e) => {
  if (e.request.method === 'GET' && new URL(e.request.url).origin === location.origin) e.respondWith(respond(e.request));
});
