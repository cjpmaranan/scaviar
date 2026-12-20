// Scaviar service worker: loads the newest version of the app when the network is quick,
// uses the saved copy when the network is slow or offline (so the app never hangs on the logo), and shows Vault alerts.
const CACHE = 'scaviar-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== LIBCACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
const LIBCACHE = 'scaviar-libs-v1'; // tools' helper code (PDF, Excel, Word, scanner…) and fonts, kept so the tools work offline
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method === 'GET' && (u.host === 'cdn.jsdelivr.net' || u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') && !/\.(onnx|bin|tflite|task|wasm\.map)$/i.test(u.pathname)) {
    e.respondWith((async () => { // versioned library files never change: use the saved copy first, fetch once
      const c = await caches.open(LIBCACHE), saved = await c.match(r.url);
      if (saved) { if (u.host === 'fonts.googleapis.com') fetch(r).then(res => { if (res && (res.ok || res.type === 'opaque')) c.put(r.url, res.clone()); }).catch(() => {}); return saved; }
      const res = await fetch(r); if (res && (res.ok || res.type === 'opaque')) c.put(r.url, res.clone()).catch(() => {}); return res; })());
    return; }
  if (r.method !== 'GET' || u.origin !== location.origin) return; // only our own files
  if (u.pathname.includes('/models/')) return; // AI models have their own storage
  const key = u.origin + u.pathname; // ?v=… versions share one saved copy
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(key);
    const net = fetch(r, {cache: 'no-store'}).then(res => { if (res && res.ok) c.put(key, res.clone()).catch(() => {}); return res; });
    if (!saved) return net.catch(() => fetch(r));
    // newest version if it arrives within 4 s; otherwise the saved copy now (the new one is still saved for next time)
    const late = new Promise(ok => setTimeout(() => ok(saved), 4000));
    try { return await Promise.race([net, late]); } catch (err) { return saved; }
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => { for (const c of list) { if ('focus' in c) return c.focus(); } return self.clients.openWindow('./'); }));
});
