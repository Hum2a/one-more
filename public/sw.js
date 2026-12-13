const SHELL = 'one-more-shell-v3'
const ART = 'one-more-art-v1'

function isHeavyAsset(url) {
  try {
    const path = new URL(url).pathname
    return path.includes('/p5/')
  } catch {
    return false
  }
}

self.addEventListener('install', (event) => {
  // First load is the shell only. Licensed art is fetched when an image asks for it.
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(['./', './manifest.webmanifest'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL, ART])
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  if (isHeavyAsset(event.request.url)) {
    event.respondWith(fetch(event.request).then((response) => {
      if (response.ok) {
        const copy = response.clone()
        caches.open(ART).then((cache) => cache.put(event.request, copy))
      }
      return response
    }).catch(() => caches.match(event.request)))
    return
  }
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone()
        caches.open(SHELL).then((cache) => cache.put(event.request, copy))
        return response
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('./'))),
  )
})
