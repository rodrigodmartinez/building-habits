/* Keeps a copy of the app on the device, so it opens without a connection.
   The page and config.js come from the network when there is one, so updates arrive by themselves. */
const CACHE = 'building-habits-7f7ce5fef2';
const FILES = ['./', 'config.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('building-habits-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
async function fresh(req, key) {
  const cache = await caches.open(CACHE), kept = () => cache.match(key);
  const net = fetch(req).then(res => { if (res.ok && !res.redirected) cache.put(key, res.clone()); return res; });
  const slow = new Promise(done => setTimeout(async () => { const k = await kept(); if (k) done(k); }, 3500)); // a weak signal shouldn't keep you waiting
  try { return await Promise.race([net, slow]); } catch (e) { const k = await kept(); if (k) return k; throw e; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Dropbox is never touched or stored here
  if (e.request.mode === 'navigate') return e.respondWith(fresh(e.request, './'));
  if (u.pathname.endsWith('/config.js')) return e.respondWith(fresh(e.request, 'config.js'));
  e.respondWith(caches.match(e.request).then(k => k || fetch(e.request)));
});
