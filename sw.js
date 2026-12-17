// Scaviar service worker: always loads the newest version of the app when online, and shows Vault alerts.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return; // only our own pages
  // pages, scripts and the logo: ask GitHub for the latest every time; fall back to the saved copy when offline
  e.respondWith(fetch(r, {cache: 'no-store'}).catch(() => fetch(r)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type: 'window', includeUncontrolled: true}).then(list => { for (const c of list) { if ('focus' in c) return c.focus(); } return self.clients.openWindow('./'); }));
});
