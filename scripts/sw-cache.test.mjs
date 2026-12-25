import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

function serviceWorker() {
  const entries = new Map()
  const cache = {
    async delete(request) { return entries.delete(String(request.url ?? request)) },
    async put(request, response) { entries.set(String(request.url ?? request), response) },
    async keys() { return [...entries.keys()] },
    async match(request) { return entries.get(String(request.url ?? request)) },
  }
  const context = { self: { addEventListener() {} }, caches: { open: async () => cache }, Response, Headers, Promise, URL, Blob }
  vm.createContext(context)
  vm.runInContext(`${readFileSync('public/sw.js', 'utf8')}\nself.rememberArt = rememberArt`, context)
  return { rememberArt: context.self.rememberArt, entries }
}

describe('art runtime cache', () => {
  it('keeps at most 80 entries and discards the oldest', async () => {
    const { rememberArt, entries } = serviceWorker()
    for (let index = 0; index < 81; index++) {
      await rememberArt(`https://example.test/p5/${index}`, new Response('a'))
    }
    expect(entries.size).toBe(80)
    expect(entries.has('https://example.test/p5/0')).toBe(false)
    expect(entries.has('https://example.test/p5/80')).toBe(true)
  })

  it('evicts before insertion and touches a reused entry without rebuffering', async () => {
    const { rememberArt, entries } = serviceWorker()
    // Simulate six cached chunks at the exact 48 MiB limit without allocating large fixtures.
    const cached = () => new Response('x', { headers: { 'x-one-more-cache-bytes': String(8 * 1024 * 1024) } })
    for (let index = 0; index < 6; index++) await rememberArt(`https://example.test/p5/${index}`, cached(), true)
    await rememberArt('https://example.test/p5/0', cached(), true)
    await rememberArt('https://example.test/p5/6', cached(), true)
    expect(entries.size).toBe(6)
    expect(entries.has('https://example.test/p5/1')).toBe(false)
    expect(entries.has('https://example.test/p5/0')).toBe(true)
    expect([...entries.values()].reduce((sum, value) => sum + Number(value.headers.get('x-one-more-cache-bytes')), 0)).toBe(48 * 1024 * 1024)
  })

  it('does not cache an item larger than the single-item budget', async () => {
    const { rememberArt, entries } = serviceWorker()
    await rememberArt('https://example.test/p5/large', new Response(new Uint8Array(8 * 1024 * 1024 + 1)))
    expect(entries.size).toBe(0)
  })
})
