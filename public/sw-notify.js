// Added to the app's service worker: a click on a reminder opens the app and tells it which one.
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const notice = e.notification.data
  if (!notice?.href) return
  e.waitUntil(
    (async () => {
      const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      if (!page) return self.clients.openWindow(self.registration.scope + notice.href)
      page.postMessage({ nous: { action: e.action || 'open', notice } })
      if (!e.action) await page.focus()
    })(),
  )
})
