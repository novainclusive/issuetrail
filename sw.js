// Issuetrail service worker. Keeps the app available offline.
// Pages are fetched from the network first so a new index.html is picked up as soon as you are online.
// Other apps share this origin (novainclusive.github.io), so this worker only touches its own caches and its own folder.
const PREFIX = 'issuetrail-';
const VERSION = '4.46';
const CACHE = PREFIX + 'v' + VERSION;
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './version.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then(list => list.forEach(client => {
        try { client.postMessage({ type: 'it-version', version: VERSION }); } catch (e) {}
      }))
  );
});

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="en"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>Issue Trail</title>' +
    '<body style="margin:0;padding:24px;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;background:#fff">' +
    '<h1 style="font-size:1.375rem">Issue Trail</h1>' +
    '<p>The app could not load. Open Issue Trail once while you are online, then it works offline.</p>' +
    '</body></html>',
    { headers: { 'content-type': 'text/html; charset=utf-8' } }
  );
}

self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  const isDoc = req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') !== -1;
  const noCache = url.pathname.endsWith('/version.json');
  event.respondWith(
    fetch(req, isDoc || noCache ? { cache: 'no-store' } : undefined)
      .then(res => {
        if (res && res.ok && !noCache) {
          const copy = res.clone();
          caches.open(CACHE).then(cache => cache.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() =>
        caches.match(req, { ignoreSearch: isDoc }).then(hit => {
          if (hit) return hit;
          if (!isDoc) return Response.error();
          return caches.match('./index.html').then(saved => saved || offlinePage());
        })
      )
  );
});

self.addEventListener('message', event => {
  if (event.data === 'IT_VERSION' && event.source) {
    try { event.source.postMessage({ type: 'it-version', version: VERSION }); } catch (e) {}
  }
});
