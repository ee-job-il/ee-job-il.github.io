// Service worker: shows job alerts sent to this device and opens the job when tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
// Pages are always checked with the server, so the app on the home screen shows the newest version.
self.addEventListener('fetch', event => {
  const r = event.request;
  if (r.mode !== 'navigate' || r.method !== 'GET') return;
  event.respondWith(fetch(r.url, {cache: 'no-cache', credentials: 'same-origin'}).catch(() => fetch(r)));
});
// badge: Android keeps only its shape and paints it white, so it is the logo's outline on a transparent background.
self.addEventListener('push', event => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch { m = {body: event.data?.text() || ''}; }
  event.waitUntil(self.registration.showNotification(m.title || 'משרה חדשה', {
    body: m.body || '', icon: 'icon-192.png', badge: 'badge-96.png', lang: 'he', dir: 'rtl', data: {url: m.url || './'},
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || './';
  event.waitUntil(self.clients.openWindow(url));
});
