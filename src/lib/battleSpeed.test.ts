import { describe, expect, it } from 'vitest'
import { cssScale, defaultSpeeds, nextSpeed, normalizeSpeeds, scaleMs, speedFactor } from './battleSpeed'

describe('battle speed', () => {
  it('scales delays and collapses them for instant', () => {
    expect(scaleMs(1250, '1x')).toBe(1250)
    expect(scaleMs(1250, '2x')).toBe(625)
    expect(scaleMs(1000, '4x')).toBe(250)
    expect(scaleMs(1250, 'instant')).toBe(0)
    expect(speedFactor('instant')).toBe(Infinity)
    expect(cssScale('4x')).toBe(0.25)
    expect(cssScale('instant')).toBeLessThan(0.05)
  })

  it('cycles through every speed and wraps', () => {
    expect(['1x', '2x', '4x', 'instant'].map((s) => nextSpeed(s as '1x'))).toEqual(['2x', '4x', 'instant', '1x'])
  })

  it('normalizes stored values per mode and ignores junk', () => {
    expect(normalizeSpeeds(null)).toEqual(defaultSpeeds())
    expect(normalizeSpeeds({ quick: '4x', waves: 'warp', boss: 'instant', extra: '2x' })).toEqual({ quick: '4x', waves: '1x', boss: 'instant', palace: '1x', mementos: '1x', challenge: '1x' })
    expect(normalizeSpeeds('4x')).toEqual(defaultSpeeds())
  })
})

describe('speed persistence', () => {
  it('round-trips per-mode speeds through storage and survives bad data', async () => {
    const { readSpeeds, writeSpeeds, SPEED_STORAGE_KEY } = await import('./battleSpeed')
    const store = new Map<string, string>()
    const fake = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) } }
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', { value: fake, configurable: true })
    try {
      writeSpeeds({ quick: '2x', waves: '4x', boss: 'instant', palace: '1x', mementos: '1x', challenge: '1x' })
      expect(readSpeeds()).toEqual({ quick: '2x', waves: '4x', boss: 'instant', palace: '1x', mementos: '1x', challenge: '1x' })
      store.set(SPEED_STORAGE_KEY, '{not json')
      expect(readSpeeds()).toEqual(defaultSpeeds())
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original)
      else delete (globalThis as { localStorage?: unknown }).localStorage
    }
  })
})
