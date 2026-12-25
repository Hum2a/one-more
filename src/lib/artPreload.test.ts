import { describe, expect, it } from 'vitest'
import { preloadImages } from './artPreload'

describe('art preloading', () => {
  it('globally caps decodes and deduplicates overlapping callers', async () => {
    let active = 0
    let peak = 0
    const calls: string[] = []
    const load = async (url: string) => {
      calls.push(url)
      active++; peak = Math.max(peak, active)
      await Promise.resolve()
      active--
    }
    await Promise.all([
      preloadImages(['g1', 'g2', 'g3', 'g4'], load),
      preloadImages(['g1', 'g5', 'g6', 'g7'], load, 3, true),
    ])
    expect(peak).toBeLessThanOrEqual(3)
    expect(calls.filter((url) => url === 'g1')).toHaveLength(1)
    expect(calls).toHaveLength(7)
  })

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
