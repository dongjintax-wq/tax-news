// 인터넷이 되면 항상 최신을, 안 되면 마지막으로 본 화면을 보여줍니다.
// 버전은 배포할 때 scripts/build.js가 파일 내용에 맞춰 자동으로 넣습니다.
const CACHE = 'taxnews-dev';
const SHELL = ['./', 'app.js', 'style.css', 'icon.svg', 'icon-192.png', 'manifest.webmanifest'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith('taxnews-') && k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    if (!old.length) return; // 첫 설치
    // 새 버전으로 바뀌면 열려 있는 앱 화면을 다시 엽니다. (기다리면 활성화가 끝나지 않으므로 await 하지 않음)
    for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
  })());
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
    const res = await fetch(key, { cache: 'no-cache' }); // 휴대폰에 남은 예전 파일을 쓰지 않도록 항상 서버에 확인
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
