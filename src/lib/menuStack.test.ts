import { describe, expect, it } from 'vitest'
import { canGoBack, confirmCopy, emptyMenu, goBack, pushMenu, remember, resetMenu, riskyKind, setPending } from './menuStack'

describe('menu back-stack', () => {
  it('opens a submenu and returns to main in two backs from targeting', () => {
    let machine = emptyMenu()
    expect(canGoBack(machine)).toBe(false)
    machine = pushMenu(machine, 'skills')
    expect(machine.stack).toEqual(['main', 'skills'])
    machine = setPending(machine, { action: 'skill', skillId: 'agi', side: 'enemy' })
    expect(canGoBack(machine)).toBe(true)
    machine = goBack(machine)
    expect(machine.pending).toBeNull()
    expect(machine.stack).toEqual(['main', 'skills'])
    machine = goBack(machine)
    expect(machine.stack).toEqual(['main'])
    expect(goBack(machine)).toEqual(machine)
  })

  it('undoes confirm before targeting', () => {
    let machine = setPending(emptyMenu(), { action: 'item', itemId: 'medicine', side: 'party' })
    const copy = confirmCopy('item')
    machine = { ...machine, confirm: { ...copy, action: { type: 'item', itemId: 'medicine', targetUid: 'p0' } } }
    machine = goBack(machine)
    expect(machine.confirm).toBeNull()
    expect(machine.pending?.itemId).toBe('medicine')
  })

  it('remembers the last skill per actor and resets after a commit', () => {
    const machine = remember(pushMenu(emptyMenu(), 'items'), 'joker', { skillId: 'agi' })
    expect(machine.lastByActor.joker.skillId).toBe('agi')
    expect(resetMenu(machine).stack).toEqual(['main'])
    expect(resetMenu(machine).lastByActor.joker.skillId).toBe('agi')
  })

  it('flags only escape, items and down shot as needing confirm', () => {
    expect(riskyKind({ type: 'escape' })).toBe('escape')
    expect(riskyKind({ type: 'item', itemId: 'medicine', targetUid: 'a' })).toBe('item')
    expect(riskyKind({ type: 'down-shot', targetUid: 'e' })).toBe('down-shot')
    expect(riskyKind({ type: 'guard' })).toBeNull()
    expect(riskyKind({ type: 'attack', targetUid: 'e' })).toBeNull()
  })
})
