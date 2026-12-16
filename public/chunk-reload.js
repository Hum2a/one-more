/**
 * One reload after a hashed bundle 404s or a dynamic import fails.
 * sessionStorage remembers the href so a second failure does not loop.
 * Dev URLs are not under /assets/, so this stays quiet during `npm run dev`.
 */
;(function () {
  var KEY = 'one-more:asset-reload'

  function storageGet() {
    try {
      return window.sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  }

  function storageSet(value) {
    try {
      window.sessionStorage.setItem(KEY, value)
      return true
    } catch {
      return false
    }
  }

  function reloadOnce() {
    var href = window.location.href
    if (storageGet() === href) return
    if (!storageSet(href)) return
    window.location.reload()
  }

  function textOf(value) {
    if (!value) return ''
    if (typeof value === 'string') return value
    if (typeof value.message === 'string') return value.message
    return ''
  }

  function isBundledAssetUrl(value) {
    var text = textOf(value)
    if (!text) return false
    try {
      var path = new URL(text, window.location.href).pathname
      return path === '/assets' || path.indexOf('/assets/') === 0
    } catch {
      return text.indexOf('/assets/') !== -1
    }
  }

  window.addEventListener('error', function (event) {
    var target = event.target
    if (!target || target === window) return
    var tag = target.tagName
    if (tag !== 'SCRIPT' && tag !== 'LINK') return
    if (isBundledAssetUrl(target.src || target.href)) reloadOnce()
  }, true)

  window.addEventListener('vite:preloadError', function (event) {
    var payload = event && event.payload
    if (!isBundledAssetUrl(payload) && textOf(payload).indexOf('/assets/') === -1) return
    if (event.preventDefault) event.preventDefault()
    reloadOnce()
  })

  window.addEventListener('unhandledrejection', function (event) {
    var message = textOf(event && event.reason)
    if (message.indexOf('/assets/') === -1) return
    if (!/failed to fetch dynamically imported module|error loading dynamically imported module|importing a module script failed/i.test(message)) return
    if (event.preventDefault) event.preventDefault()
    reloadOnce()
  })
})()
