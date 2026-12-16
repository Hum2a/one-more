import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHUNK_RELOAD_KEY, clearChunkReloadGuard } from '../src/lib/chunkReload.ts'

const script = readFileSync(new URL('../public/chunk-reload.js', import.meta.url), 'utf8')

function install(href) {
  const listeners = new Map()
  const stored = new Map()
  let reloads = 0
  const window = {
    location: { href, reload: () => { reloads += 1 } },
    sessionStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => { stored.set(key, value) },
      removeItem: (key) => { stored.delete(key) },
    },
    addEventListener(type, fn, capture) {
      const list = listeners.get(type) ?? []
      list.push({ fn, capture: capture === true })
      listeners.set(type, list)
    },
  }
  const runner = new Function('window', `${script}\n//# sourceURL=chunk-reload.js`)
  runner(window)
  return {
    window,
    reloads: () => reloads,
    stored,
    fire(type, event) {
      for (const listener of listeners.get(type) ?? []) listener.fn(event)
    },
  }
}

describe('chunk reload guard', () => {
  it('shares its storage key with the boot clear', () => {
    expect(script).toContain(CHUNK_RELOAD_KEY)
    const removed = []
    clearChunkReloadGuard({ removeItem: (key) => { removed.push(key) } })
    expect(removed).toEqual([CHUNK_RELOAD_KEY])
  })

  it('reloads once when a hashed script fails, then stops', () => {
    const page = install('https://one-more.humza.website/')
    const event = {
      target: { tagName: 'SCRIPT', src: 'https://one-more.humza.website/assets/old-hash.js' },
    }
    page.fire('error', event)
    page.fire('error', event)
    expect(page.reloads()).toBe(1)
    expect(page.stored.get(CHUNK_RELOAD_KEY)).toBe('https://one-more.humza.website/')
  })

  it('ignores failures that are not hashed bundles', () => {
    const page = install('https://one-more.humza.website/')
    page.fire('error', { target: { tagName: 'SCRIPT', src: 'https://one-more.humza.website/src/main.tsx' } })
    page.fire('error', { target: page.window })
    page.fire('vite:preloadError', {
      payload: new Error('Failed to fetch dynamically imported module: /src/Missing.tsx'),
      preventDefault() {},
    })
    expect(page.reloads()).toBe(0)
  })

  it('reloads once for a failed dynamic import and does not loop', () => {
    const page = install('https://one-more.humza.website/?seed=1')
    let prevented = 0
    const event = {
      payload: new Error('Failed to fetch dynamically imported module: https://one-more.humza.website/assets/Battle-xyz.js'),
      preventDefault: () => { prevented += 1 },
    }
    page.fire('vite:preloadError', event)
    page.fire('vite:preloadError', event)
    expect(page.reloads()).toBe(1)
    expect(prevented).toBe(2)
  })
})
