const CACHE = 'one-more-v2'

function isHeavyAsset(url) {
  try {
    const path = new URL(url).pathname
    return path.includes('/p5/')
  } catch {
    return false
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(['./', './manifest.webmanifest'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  // Official art under /p5/ is large — network only, never precache or runtime-cache.
  if (isHeavyAsset(event.request.url)) {
    event.respondWith(fetch(event.request))
    return
  }
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone()
        caches.open(CACHE).then((cache) => cache.put(event.request, copy))
        return response
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('./'))),
  )
})
