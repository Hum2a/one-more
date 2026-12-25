import { describe, expect, it } from 'vitest'
import { FLAG_DEFAULTS, FLAG_STORAGE_KEY, isFlagOn, resolveFlags, writeFlagOverride } from './flags'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    values,
  }
}

describe('feature flags', () => {
  it('defaults every flag off', () => {
    expect(resolveFlags({})).toEqual(FLAG_DEFAULTS)
    expect(isFlagOn('renderer3d', {})).toBe(false)
    expect(isFlagOn('multiplayer', {})).toBe(false)
    expect(isFlagOn('cloudSync', {})).toBe(false)
  })

  it('applies env then storage then URL, with URL winning', () => {
    const storage = memoryStorage({ [FLAG_STORAGE_KEY]: JSON.stringify({ renderer3d: true, multiplayer: true }) })
    const env = { VITE_FLAG_RENDERER3D: 'true', VITE_FLAG_MULTIPLAYER: 'false' }
    expect(resolveFlags({ env, storage, search: '?flag.multiplayer=1&flag.cloudSync=0' })).toEqual({
      renderer3d: true,
      multiplayer: true,
      cloudSync: false,
    })
  })

  it('supports an explicit renderer override', () => {
    expect(resolveFlags({ search: '?renderer=3d' }).renderer3d).toBe(true)
    expect(resolveFlags({ env: { VITE_FLAG_RENDERER3D: 'true' }, search: '?renderer=2d' }).renderer3d).toBe(false)
  })

  it('parses a flags list and localStorage writes', () => {
    const storage = memoryStorage()
    writeFlagOverride('cloudSync', true, storage)
    expect(JSON.parse(storage.values.get(FLAG_STORAGE_KEY)!)).toEqual({ cloudSync: true })
    expect(resolveFlags({ storage, search: '?flags=renderer3d,-cloudSync' })).toEqual({
      renderer3d: true,
      multiplayer: false,
      cloudSync: false,
    })
  })
})
