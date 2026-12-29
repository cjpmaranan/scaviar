// Scaviar service worker: opens the app instantly from the saved copy (no waiting on the network),
// fetches the newest version quietly in the background, and tells the app when an update is ready.
// A Reload from the start-up guard (?fresh=…) always gets a fresh copy, so a bad download can never get stuck.
const CACHE = 'scaviar-v4';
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
  const isApp = /\/app\.js$/.test(u.pathname), isPage = r.mode === 'navigate' || /\/(index\.html)?$/.test(u.pathname);
  const isPart = /\.js$/.test(u.pathname) && u.searchParams.has('v'); // word84.js?v=… too: a new page never gets an old part
  const key = isApp || isPart ? u.origin + u.pathname + u.search : u.origin + u.pathname; // app.js?v=… is one fixed version; other files share one saved copy
  e.respondWith((async () => {
    const c = await caches.open(CACHE), saved = await c.match(key), before = saved && isPage ? saved.clone() : null; // own copy for comparing versions
    const fresh = u.searchParams.has('fresh');
    // ask "is my saved copy still the newest?" first: when it is, the site answers with a few bytes instead of the whole app (about 1 MB)
    const tag = saved && !fresh && saved.headers.get('etag');
    const net = fetch(r.url, Object.assign({cache: 'no-store', credentials: 'same-origin'}, tag ? {headers: {'If-None-Match': tag}} : {})).then(async res => {
      if (res && res.status === 304) return saved;
      if (res && res.ok && res.type === 'basic') {
        if (isPage) await pageSaved(c, key, res.clone(), before); else { await c.put(key, res.clone()).catch(() => {}); if (isPart) for (const q of await c.keys()) if (q.url !== key && new URL(q.url).pathname === u.pathname) c.delete(q); }
      }
      return res;
    });
    if (fresh || !saved) return net.catch(() => saved || fetch(r));
    if (isApp) return saved; // a fixed version never changes
    e.waitUntil(net.catch(() => {})); // refresh quietly for next time
    return saved;
  })());
});
// a new page version: save the app code it needs first (so the next open works offline too), then let open windows know
async function pageSaved(c, key, res, old) {
  const txt = await res.clone().text(), m = txt.match(/src="(app\.js\?v=[\w.-]+)"/);
  if (m) { const au = new URL(m[1], key).href; if (!(await c.match(au))) { try { const ar = await fetch(au, {cache: 'no-store'}); if (!ar.ok) return; await c.put(au, ar); } catch (err) { return; } } }
  await c.put(key, res);
  const oldTxt = old ? await old.clone().text() : '';
  if (old && oldTxt !== txt) {
    const keep = m ? new URL(m[1], key).href : '';
    for (const k of await c.keys()) if (/\/app\.js\?/.test(k.url) && k.url !== keep && !oldTxt.includes(new URL(k.url).pathname.slice(1) + new URL(k.url).search)) c.delete(k); // drop versions older than the last two
    for (const w of await self.clients.matchAll({type: 'window'})) w.postMessage({type: 'updateReady'});
  }
}
// Phone notifications (Notes reminders): the push itself is empty; ask Scaviar's server what to show — works with the app closed
const SERVER = 'https://script.google.com/macros/s/AKfycbzRu8-OD2qi5LCxnWpj9KPV12v9Mvl1bXxmQe6ROYXTZ51gNrSPBuCzPOKbLUQZfuRM/exec';
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let msgs = [];
    try { const sub = await self.registration.pushManager.getSubscription(); const ab = new AbortController(), tm = setTimeout(() => ab.abort(), 12000), r = await fetch(SERVER, {signal: ab.signal, method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify({action: 'pushPeek', endpoint: sub && sub.endpoint})}); clearTimeout(tm); const j = await r.json(); msgs = (j && j.msgs) || []; } catch (err) {}
    if (!msgs.length) msgs = [{title: 'Scaviar', body: 'You have something new. Open Scaviar to see it.', tag: 'scv', url: './'}]; // a push must always show something
    for (const m of msgs) await self.registration.showNotification(m.title || 'Reminder', {body: m.body || '', tag: m.tag || 'scv', renotify: true, icon: 'icon.png', badge: 'icon.png', data: {url: m.url || './'}});
    try { if (self.navigator.setAppBadge) self.navigator.setAppBadge(Math.max(msgs.length, (await self.registration.getNotifications()).length)); } catch (err) {}
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const url = (e.notification.data && e.notification.data.url) || './';
  // the address is also written down: an app iPhone put to sleep can miss the message below
  const note = caches.open('scv-open').then(c => c.put(new URL('./pending-open', self.registration.scope).href, new Response(JSON.stringify({url, at: Date.now()})))).catch(() => {});
  e.waitUntil(note.then(() => self.clients.matchAll({type: 'window', includeUncontrolled: true})).then(list => {
    for (const c of list) { if ('focus' in c) { c.postMessage({type: 'openUrl', url}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
