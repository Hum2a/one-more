import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultPrefs, normalizePrefs } from './prefs'
import { prefersReducedMotion } from './juice'

afterEach(() => vi.unstubAllGlobals())

describe('accessibility preferences', () => {
  it('normalizes saved display choices and falls back from invalid values', () => {
    expect(normalizePrefs({ textSize: 'double', motion: 'reduce', highContrast: true, readingFont: true, colourPalette: 'blue-amber' })).toMatchObject({
      textSize: 'double', motion: 'reduce', highContrast: true, readingFont: true, colourPalette: 'blue-amber',
    })
    expect(normalizePrefs({ textSize: 'giant', motion: 'flash', highContrast: 'yes', colourPalette: 'other' })).toMatchObject({
      textSize: defaultPrefs().textSize, motion: 'system', highContrast: false, colourPalette: 'standard',
    })
  })
  it('honors the in-app reduced-motion choice ahead of the device setting', () => {
    vi.stubGlobal('document', { documentElement: { dataset: { motion: 'reduce' } } })
    expect(prefersReducedMotion({ matches: false })).toBe(true)
    vi.stubGlobal('document', { documentElement: { dataset: { motion: 'system' } } })
    expect(prefersReducedMotion({ matches: true })).toBe(true)
    expect(prefersReducedMotion({ matches: false })).toBe(false)
  })
})
