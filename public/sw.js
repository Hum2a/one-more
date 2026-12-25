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

async function rememberArt(request, response, alreadyCached = false) {
  if (!response || !response.ok || response.status === 206 || response.type === 'opaque' || !response.body) return
  const declared = Number(response.headers.get('content-length') || 0)
  if (declared > MAX_ITEM_BYTES) return
  const cachedBytes = alreadyCached ? response.headers.get('x-one-more-cache-bytes') : null
  // Cache hits already carry the verified size; do not buffer their bodies again.
  let size = cachedBytes === null ? 0 : Number(cachedBytes)
  let stored = response
  if (cachedBytes === null) {
    const reader = response.body?.getReader()
    const chunks = []
    if (reader) {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > MAX_ITEM_BYTES) { void reader.cancel().catch(() => {}); return }
        chunks.push(value)
      }
    }
    const headers = new Headers(response.headers)
    headers.set('x-one-more-cache-bytes', String(size))
    headers.delete('content-encoding')
    headers.set('content-length', String(size))
    stored = new Response(new Blob(chunks), { status: response.status, statusText: response.statusText, headers })
  }
  if (!Number.isFinite(size) || size < 0 || size > MAX_ITEM_BYTES) return
  const cache = await caches.open(ART)
  // Evict before inserting so the byte/entry budget is never exceeded even transiently.
  await cache.delete(request)
  const keys = await cache.keys()
  let total = 0
  for (const key of keys) {
    const hit = await cache.match(key)
    total += Number(hit?.headers.get('x-one-more-cache-bytes') || 0)
  }
  while (keys.length >= ART_ENTRIES || total + size > ART_BYTES) {
    const oldest = keys.shift()
    const hit = await cache.match(oldest)
    total -= Number(hit?.headers.get('x-one-more-cache-bytes') || 0)
    await cache.delete(oldest)
  }
  await cache.put(request, stored)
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
  if (event.request.method !== 'GET' || event.request.headers.has('Range')) return
  if (isHeavyAsset(event.request.url)) {
    event.respondWith(caches.open(ART).then(async (cache) => {
      const cached = await cache.match(event.request)
      if (cached) {
        const copy = cached.clone()
        event.waitUntil((artWrites = artWrites.then(() => rememberArt(event.request, copy, true)).catch(() => {})))
        return cached
      }
      const response = await fetch(event.request)
      const copy = response.clone()
      event.waitUntil((artWrites = artWrites.then(() => rememberArt(event.request, copy)).catch(() => {})))
      return response
    }).catch(() => caches.match(event.request)))
    return
  }
  event.respondWith(fetch(event.request).then((response) => {
    rememberShell(event, event.request, response)
    return response
  }).catch(() => caches.match(event.request).then((hit) => hit || caches.match('./'))))
})
