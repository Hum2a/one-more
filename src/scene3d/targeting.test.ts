import { describe, expect, it } from 'vitest'
import { pickTarget } from './targeting'
import type { SceneUnit } from './presentation'

describe('3D picking boundary', () => {
  it('maps the nearest hit only when shared DOM/engine selection allows it', () => {
    const units = [{ uid: 'target', targetable: true }, { uid: 'blocked', targetable: false }] as SceneUnit[]
    expect(pickTarget(units, 'target')).toBe('target')
    expect(pickTarget(units, 'blocked')).toBeNull()
    expect(pickTarget(units, 'missing')).toBeNull()
    expect(pickTarget(units)).toBeNull()
    expect(pickTarget([{ ...units[0], targetable: false }], 'target')).toBeNull()
    // Revive-only targeting can legitimately permit a downed unit.
    expect(pickTarget([{ ...units[0], alive: false, down: true }], 'target')).toBe('target')
  })
})
