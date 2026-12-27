// Phone notifications only. It keeps no copy of the pages, so a new version always loads.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data.json() } catch { /* an empty message */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Daif Academy Salaries', { body: d.body || 'Open the app to see what is new.', icon: 'coins-192.png', badge: 'badge-96.png', tag: d.tag || 'salary', renotify: true }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((all) => {
    const own = all.find((w) => w.url.startsWith(self.registration.scope))
    if (!own) return self.clients.openWindow('./')
    own.postMessage('news')
    return own.focus()
  }))
})
