// Service worker: shows job alerts sent to this device and opens the job when tapped.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('push', event => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch { m = {body: event.data?.text() || ''}; }
  event.waitUntil(self.registration.showNotification(m.title || 'משרה חדשה', {
    body: m.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'he', dir: 'rtl', data: {url: m.url || './'},
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url || './';
  event.waitUntil(self.clients.openWindow(url));
});
