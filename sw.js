// Offline support for the app files: network-first so updates show up right away.
// Hero images come from Valve's CDN and use the normal browser cache.
const CACHE = 'dota-picker-v111b';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'heroes.js', 'counters.js', 'manifest.webmanifest', 'icons/icon.svg?v=2', 'icons/icon-192.png?v=2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true })));
  }
});
