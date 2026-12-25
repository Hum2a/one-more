import { describe, expect, it } from 'vitest'
import { preloadImages } from './artPreload'

describe('art preloading', () => {
  it('caps concurrent decodes and tolerates missing licensed slots', async () => {
    let active = 0
    let peak = 0
    const seen: string[] = []
    await preloadImages(['a', 'b', 'c', 'd'], async (url) => {
      active++
      peak = Math.max(peak, active)
      await Promise.resolve()
      seen.push(url)
      active--
      if (url === 'b') throw new Error('unavailable')
    }, 2)
    expect(peak).toBe(2)
    expect(seen).toEqual(['a', 'b', 'c', 'd'])
    expect(await preloadImages(['a', 'c'], async () => { throw new Error('already decoded') })).toBeUndefined()
  })
})
