// Makes Grow open without internet. The page itself is always fetched fresh when online, so updates arrive
// on the next visit; the other files have their content in their name and never change.
const CACHE = 'grow-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const keep = (key) => (r) => { if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(key, copy))); } return r; };
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(url.pathname === '/' ? keep('/') : (r) => r).catch(() => caches.match('/')));
  else e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(keep(e.request))));
});
