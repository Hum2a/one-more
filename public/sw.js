const SHELL = 'one-more-shell-v5'
// Replaced from the generated asset index during the production build.
const ART = 'one-more-art-__P5_INDEX_HASH__'
const ART_BYTES = 48 * 1024 * 1024
const ART_ENTRIES = 80
const MAX_ITEM_BYTES = 8 * 1024 * 1024
let artWrites = Promise.resolve()

function isHeavyAsset(url) {
  try { return new URL(url).pathname.includes('/p5/') } catch { return false }
}

async function rememberArt(request, response) {
  if (!response || !response.ok || response.type === 'opaque') return
  const bytes = await response.clone().arrayBuffer()
  if (bytes.byteLength > MAX_ITEM_BYTES) return
  const cache = await caches.open(ART)
  // Reinsert to make Cache.keys() oldest first, so recently used items survive.
  await cache.delete(request)
  const headers = new Headers(response.headers)
  headers.set('x-one-more-cache-bytes', String(bytes.byteLength))
  await cache.put(request, new Response(bytes, { status: response.status, statusText: response.statusText, headers }))
  const keys = await cache.keys()
  let total = 0
  for (const key of keys) {
    const hit = await cache.match(key)
    total += Number(hit?.headers.get('x-one-more-cache-bytes') || 0)
  }
  while (keys.length > ART_ENTRIES || total > ART_BYTES) {
    const oldest = keys.shift()
    const hit = await cache.match(oldest)
    total -= Number(hit?.headers.get('x-one-more-cache-bytes') || 0)
    await cache.delete(oldest)
  }
}

function rememberShell(event, request, response) {
  if (!response || !response.ok) return
  event.waitUntil(caches.open(SHELL).then((cache) => cache.put(request, response.clone())).catch(() => {}))
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(['./', './manifest.webmanifest'])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL, ART])
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return
  if (isHeavyAsset(event.request.url)) {
    event.respondWith(caches.open(ART).then(async (cache) => {
      const cached = await cache.match(event.request)
      if (cached) {
        event.waitUntil((artWrites = artWrites.then(() => rememberArt(event.request, cached)).catch(() => {})))
        return cached
      }
      const response = await fetch(event.request)
      event.waitUntil((artWrites = artWrites.then(() => rememberArt(event.request, response)).catch(() => {})))
      return response
    }).catch(() => caches.match(event.request)))
    return
  }
  event.respondWith(fetch(event.request).then((response) => {
    rememberShell(event, event.request, response)
    return response
  }).catch(() => caches.match(event.request).then((hit) => hit || caches.match('./'))))
})
