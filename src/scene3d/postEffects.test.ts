import { describe, expect, it } from 'vitest'
import { activePostFlags, createPostEffects } from './postEffects'

describe('original post effects', () => {
  it('gates every pass at runtime and reserves bloom for impacts', () => {
    expect(activePostFlags(true, false, false, false)).toEqual({ halftone: true, vignette: true, grade: true, bloom: false })
    expect(activePostFlags(true, false, false, true).bloom).toBe(true)
    for (const flags of [activePostFlags(false, false, false, true), activePostFlags(true, true, false, true), activePostFlags(true, false, true, true)]) {
      expect(Object.values(flags).some(Boolean)).toBe(false)
    }
  })
  it('allocates and disposes original resources without authored art or a DOM', () => {
    expect(() => createPostEffects().dispose()).not.toThrow()
  })
})
