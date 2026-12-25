import { describe, expect, it } from 'vitest'
import { arenaUnitPropsEqual, unitAnimation, type ArenaUnitProps } from './combat'
import type { Combatant } from '../engine'
import type { Anim } from '../ui/types'

describe('arena render budget', () => {
  const select = () => {}
  const ids = ['a', 'b', 'c', 'd', 'e', 'f']
  const initial: ArenaUnitProps[] = ids.map((uid, index) => ({
    unit: { uid } as Combatant,
    active: uid === 'a', targetable: false, onSelect: select,
    anim: null, kbd: { index, current: false },
  }))
  const anim: Anim = { actorUid: 'a', targetUids: ['e'], kind: 'attack', key: 1 }

  it('only rerenders actor and target during cosmetic updates, not six cards', () => {
    const next = initial.map((props) => ({
      ...props, kbd: { ...props.kbd! }, anim: unitAnimation(anim, props.unit.uid),
      popup: props.unit.uid === 'e' ? { label: '20', key: 1 } : undefined,
    }))
    expect(next.filter((props, i) => !arenaUnitPropsEqual(initial[i], props)).length).toBe(2)
    expect(initial.filter((props, i) => !arenaUnitPropsEqual(next[i], props)).length).toBe(2)
  })

  it('still updates changed engine state, keyboard focus and action callbacks', () => {
    const p = initial[0]
    expect(arenaUnitPropsEqual(p, { ...p, unit: { ...p.unit, hp: 10 } })).toBe(false)
    expect(arenaUnitPropsEqual(p, { ...p, kbd: { index: 0, current: true } })).toBe(false)
    expect(arenaUnitPropsEqual(p, { ...p, onSelect: () => {} })).toBe(false)
    expect(arenaUnitPropsEqual(p, { ...p, targetable: true })).toBe(false)
  })
})
