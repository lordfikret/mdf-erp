/* Notifications only. Deliberately no fetch/cache handler: ERP data/chunks stay online. */
const notificationPaths = new Set(['/tasks', '/notification-settings', '/cup-ors-sevkiyat', '/shipments', '/kalite-kontrol/gkk-takip', '/karantina', '/mesailer', '/mesailerim']);
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
const binding = (write, value) => new Promise((resolve, reject) => {
  const open = indexedDB.open('medef-push', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('settings');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const db = open.result, tx = db.transaction('settings', write ? 'readwrite' : 'readonly');
    const result = write ? tx.objectStore('settings').put(value, 'owner') : tx.objectStore('settings').get('owner');
    tx.oncomplete = () => { const answer = result.result; db.close(); resolve(answer); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  };
});
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  if (event.data?.type === 'PUSH_ACCOUNT') event.waitUntil((async () => {
    try {
      await binding(true, event.data.ownerId);
      if (self.registration.getNotifications) {
        const notifications = await self.registration.getNotifications();
        notifications.filter(item => !event.data.ownerId || item.data?.ownerId !== event.data.ownerId).forEach(item => item.close());
      }
      event.ports[0]?.postMessage({ ok: true });
    } catch { event.ports[0]?.postMessage({ ok: false }); }
  })());
});
self.addEventListener('push', event => event.waitUntil((async () => {
  let message; try { message = event.data?.json(); } catch { return; }
  if (!message?.ownerId || await binding(false) !== message.ownerId) return;
  const url = new URL(message.url || '/tasks', self.location.origin);
  if (url.origin !== self.location.origin || !notificationPaths.has(url.pathname)) return;
  await self.registration.showNotification(String(message.title || 'Yeni görev').slice(0, 80), { body: String(message.body || '').slice(0, 240), icon: '/api/notifications/icon?size=192', tag: String(message.tag || 'task'), renotify: false, data: { url: url.href, ownerId: message.ownerId } });
})()));
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    if (await binding(false) !== event.notification.data?.ownerId) return;
    const url = new URL(event.notification.data.url, self.location.origin);
    if (url.origin !== self.location.origin || !notificationPaths.has(url.pathname)) return;
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const page = clients.find(client => new URL(client.url).origin === self.location.origin);
    if (page) { await page.navigate(url.href); await page.focus(); } else await self.clients.openWindow(url.href);
  })());
});
