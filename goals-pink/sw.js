/* Keeps a copy of the page's own files so it opens without a signal. The newest version always wins when online. */
const NAME = 'goals-pink-2027';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request.mode === 'navigate' ? u.href : e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(NAME).then(x => x.put(e.request, c))); } return r; }).catch(async () => (await caches.open(NAME).then(x => x.match(e.request, { ignoreSearch: true }))) || Response.error()));
});
