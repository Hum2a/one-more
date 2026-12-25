import { describe, expect, it } from 'vitest'
import { bindingError, DEFAULT_BINDINGS, normalizeBindings, resolveBoundKey } from './keybindings'

describe('keybindings', () => {
  it('maps remapped actions and disables the old default', () => {
    const bindings = { ...DEFAULT_BINDINGS, attack: 'q' }
    expect(resolveBoundKey('q', bindings)).toBe('1')
    expect(resolveBoundKey('1', bindings)).toBe('')
  })
  it('preserves a complete swapped keyboard map on reload', () => {
    const swapped = { ...DEFAULT_BINDINGS, attack: '2', gun: '1' }
    expect(normalizeBindings(swapped)).toEqual(swapped)
  })
  it('rejects conflicts and navigation keys', () => {
    expect(bindingError({ ...DEFAULT_BINDINGS }, 'attack', '2')).toMatch(/already assigned/)
    expect(bindingError({ ...DEFAULT_BINDINGS }, 'attack', 'w')).toMatch(/reserved/)
  })
  it('restores valid saved bindings and ignores corrupt values', () => {
    expect(normalizeBindings({ attack: 'q', gun: 'q', guard: 'Control' })).toEqual({ ...DEFAULT_BINDINGS, attack: 'q' })
  })
})
