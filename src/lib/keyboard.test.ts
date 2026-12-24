import { describe, expect, it } from 'vitest'
import {
  MAIN_COMMANDS,
  commandAvailability,
  cycleIndex,
  isActivatableTarget,
  isTypingTarget,
  listShape,
  resolveShortcut,
  type ShortcutInput,
} from './keyboard'

const enabled = commandAvailability({
  playerTurn: true, ammo: 4, downShotUsed: false, oneMore: true, escapeChance: 0.4,
})

function keys(over: Partial<ShortcutInput> = {}): ShortcutInput {
  return {
    key: '',
    repeat: false,
    mod: false,
    shift: false,
    typing: false,
    composing: false,
    activatable: false,
    onListItem: false,
    blocked: false,
    screen: 'battle',
    phase: 'player',
    menu: 'main',
    pending: false,
    confirmOpen: false,
    helpOpen: false,
    inspectOpen: false,
    teamReady: true,
    oneMore: false,
    hasList: true,
    listCols: 3,
    tabCycles: false,
    wasd: true,
    commandEnabled: enabled,
    ...over,
  }
}

describe('command availability', () => {
  it('follows the command buttons', () => {
    expect(enabled).toEqual({
      attack: true, gun: true, 'down-shot': true, persona: true, item: true, guard: true, baton: true, escape: true,
    })
    expect(commandAvailability({
      playerTurn: true, ammo: 0, downShotUsed: false, oneMore: false, escapeChance: 0,
    })).toMatchObject({ gun: false, 'down-shot': false, baton: false, escape: false, attack: true })
    expect(commandAvailability({
      playerTurn: false, ammo: 8, downShotUsed: false, oneMore: true, escapeChance: 1,
    }).attack).toBe(false)
    expect(commandAvailability({
      playerTurn: true, ammo: 2, downShotUsed: true, oneMore: true, escapeChance: 0.2,
    })['down-shot']).toBe(false)
  })
})

describe('list shape', () => {
  it('uses a 3-column grid on the main command menu', () => {
    expect(listShape({ screen: 'battle', phase: 'player', menu: 'main', pending: false })).toMatchObject({ cols: 3, wasd: true, tabCycles: false })
  })

  it('cycles targets with Tab and does not use WASD during a Hold Up', () => {
    expect(listShape({ screen: 'battle', phase: 'player', menu: 'main', pending: true })).toMatchObject({ cols: 1, tabCycles: true })
    expect(listShape({ screen: 'battle', phase: 'holdup', menu: 'main', pending: false })).toMatchObject({ wasd: false, tabCycles: true })
  })

  it('has no command list on the home screen, results, or an enemy turn', () => {
    expect(listShape({ screen: 'home', phase: null, menu: 'main', pending: false }).hasList).toBe(false)
    expect(listShape({ screen: 'battle', phase: 'won', menu: 'main', pending: false }).hasList).toBe(false)
    expect(listShape({ screen: 'battle', phase: 'enemy', menu: 'main', pending: false }).hasList).toBe(false)
  })
})

describe('resolveShortcut', () => {
  it('ignores typing, composition, and Ctrl/Meta/Alt chords', () => {
    expect(resolveShortcut(keys({ key: 'm', typing: true }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: '1', composing: true }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'm', mod: true }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'Enter', mod: true }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'ArrowDown', blocked: true }))).toEqual({ type: 'none' })
  })

  it('lets Enter and Space activate a focused control once', () => {
    expect(resolveShortcut(keys({ key: 'Enter', activatable: true }))).toEqual({ type: 'native' })
    expect(resolveShortcut(keys({ key: ' ', activatable: true }))).toEqual({ type: 'native' })
  })

  it('maps the main menu to move, confirm, and digits 1–8', () => {
    expect(resolveShortcut(keys({ key: 'ArrowDown' }))).toEqual({ type: 'move', delta: 3 })
    expect(resolveShortcut(keys({ key: 'ArrowRight' }))).toEqual({ type: 'move', delta: 1 })
    expect(resolveShortcut(keys({ key: 'w' }))).toEqual({ type: 'move', delta: -3 })
    expect(resolveShortcut(keys({ key: 's' }))).toEqual({ type: 'move', delta: 3 })
    expect(resolveShortcut(keys({ key: 'Enter' }))).toEqual({ type: 'confirm-item' })
    expect(resolveShortcut(keys({ key: ' ' }))).toEqual({ type: 'confirm-item' })
    expect(MAIN_COMMANDS.map((_, index) => resolveShortcut(keys({ key: String(index + 1) })))).toEqual(
      MAIN_COMMANDS.map((command) => ({ type: 'command', command })),
    )
    expect(resolveShortcut(keys({ key: '2', commandEnabled: { ...enabled, gun: false } }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'Escape' }))).toEqual({ type: 'none' })
  })

  it('opens Baton Pass with B only during One More, and not while targeting', () => {
    expect(resolveShortcut(keys({ key: 'b', oneMore: true }))).toEqual({ type: 'command', command: 'baton' })
    expect(resolveShortcut(keys({ key: 'b', oneMore: false }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'b', oneMore: true, pending: true, tabCycles: true, listCols: 1 }))).toEqual({ type: 'none' })
  })

  it('moves skills and items, confirms, and goes back', () => {
    const list = { menu: 'skills' as const, listCols: 1, wasd: true }
    expect(resolveShortcut(keys({ ...list, key: 'ArrowDown' }))).toEqual({ type: 'move', delta: 1 })
    expect(resolveShortcut(keys({ ...list, key: 'Enter' }))).toEqual({ type: 'confirm-item' })
    expect(resolveShortcut(keys({ ...list, key: 'Escape' }))).toEqual({ type: 'cancel' })
    expect(resolveShortcut(keys({ ...list, key: 'Backspace' }))).toEqual({ type: 'cancel' })
    expect(resolveShortcut(keys({ ...list, key: '1' }))).toEqual({ type: 'none' })
  })

  it('cycles targets with Left/Right or Tab, confirms, and cancels', () => {
    const target = { pending: true, listCols: 1, tabCycles: true }
    expect(resolveShortcut(keys({ ...target, key: 'ArrowRight' }))).toEqual({ type: 'move', delta: 1 })
    expect(resolveShortcut(keys({ ...target, key: 'Tab', shift: true }))).toEqual({ type: 'move', delta: -1 })
    expect(resolveShortcut(keys({ ...target, key: 'Enter' }))).toEqual({ type: 'confirm-item' })
    expect(resolveShortcut(keys({ ...target, key: 'Escape' }))).toEqual({ type: 'cancel' })
  })

  it('treats a Hold Up as All-Out, spare, and negotiate — Esc does not spare', () => {
    const hold = { phase: 'holdup' as const, listCols: 1, tabCycles: true, wasd: false }
    expect(resolveShortcut(keys({ ...hold, key: 'a' }))).toEqual({ type: 'all-out' })
    expect(resolveShortcut(keys({ ...hold, key: 's' }))).toEqual({ type: 'spare' })
    expect(resolveShortcut(keys({ ...hold, key: 'ArrowDown' }))).toEqual({ type: 'move', delta: 1 })
    expect(resolveShortcut(keys({ ...hold, key: 'w' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ ...hold, key: 'Enter' }))).toEqual({ type: 'confirm-item' })
    expect(resolveShortcut(keys({ ...hold, key: 'Escape' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ ...hold, key: 'Backspace' }))).toEqual({ type: 'none' })
  })

  it('toggles inspect, and Esc closes it before anything else', () => {
    expect(resolveShortcut(keys({ key: 'i' }))).toEqual({ type: 'inspect' })
    expect(resolveShortcut(keys({ key: 'i', inspectOpen: true }))).toEqual({ type: 'inspect-close' })
    expect(resolveShortcut(keys({ key: 'Escape', inspectOpen: true, pending: true }))).toEqual({ type: 'inspect-close' })
    expect(resolveShortcut(keys({ key: '1', inspectOpen: true }))).toEqual({ type: 'none' })
  })

  it('only mutes and opens help during an enemy turn', () => {
    const enemy = { phase: 'enemy' as const, hasList: false, wasd: false }
    expect(resolveShortcut(keys({ ...enemy, key: 'm' }))).toEqual({ type: 'mute' })
    expect(resolveShortcut(keys({ ...enemy, key: 'h' }))).toEqual({ type: 'help-open' })
    expect(resolveShortcut(keys({ ...enemy, key: '?' }))).toEqual({ type: 'help-open' })
    expect(resolveShortcut(keys({ ...enemy, key: '1' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ ...enemy, key: 'Enter' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ ...enemy, key: 'a' }))).toEqual({ type: 'none' })
  })

  it('closes help with Esc, H, or ? and still allows mute', () => {
    expect(resolveShortcut(keys({ key: 'Escape', helpOpen: true }))).toEqual({ type: 'help-close' })
    expect(resolveShortcut(keys({ key: 'h', helpOpen: true }))).toEqual({ type: 'help-close' })
    expect(resolveShortcut(keys({ key: 'm', helpOpen: true }))).toEqual({ type: 'mute' })
    expect(resolveShortcut(keys({ key: 'a', helpOpen: true, phase: 'holdup' }))).toEqual({ type: 'none' })
  })

  it('backs out of a confirm prompt on the main command menu', () => {
    expect(resolveShortcut(keys({ key: 'Escape', confirmOpen: true }))).toEqual({ type: 'cancel' })
  })

  it('returns to the menu from settings, the codex, and the bestiary', () => {
    expect(resolveShortcut(keys({ screen: 'settings', phase: null, hasList: false, key: 'Escape' }))).toEqual({ type: 'menu' })
    expect(resolveShortcut(keys({ screen: 'codex', phase: null, hasList: false, key: 'Escape' }))).toEqual({ type: 'menu' })
    expect(resolveShortcut(keys({ screen: 'bestiary', phase: null, hasList: false, key: 'Backspace' }))).toEqual({ type: 'menu' })
    expect(resolveShortcut(keys({ screen: 'codex', phase: null, hasList: false, key: 'Escape', typing: true }))).toEqual({ type: 'menu' })
  })

  it('maps home, preview, and results', () => {
    expect(resolveShortcut(keys({ screen: 'home', phase: null, hasList: false, key: 'Enter' }))).toEqual({ type: 'confirm-primary' })
    expect(resolveShortcut(keys({ screen: 'home', phase: null, hasList: false, key: 'Enter', teamReady: false }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ screen: 'home', phase: null, hasList: false, key: '1' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ screen: 'preview', phase: 'player', listCols: 1, key: 'Enter' }))).toEqual({ type: 'confirm-primary' })
    expect(resolveShortcut(keys({ screen: 'preview', phase: 'player', listCols: 1, key: 'Escape' }))).toEqual({ type: 'menu' })
    expect(resolveShortcut(keys({ screen: 'preview', phase: 'player', listCols: 1, key: '1' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ screen: 'preview', phase: 'player', listCols: 1, key: 'Enter', activatable: true, onListItem: true }))).toEqual({ type: 'confirm-primary' })
    expect(resolveShortcut(keys({ phase: 'won', hasList: false, key: 'Enter' }))).toEqual({ type: 'confirm-primary' })
    expect(resolveShortcut(keys({ phase: 'lost', hasList: false, key: 'Escape' }))).toEqual({ type: 'menu' })
    expect(resolveShortcut(keys({ phase: 'escaped', hasList: false, key: 'm' }))).toEqual({ type: 'menu' })
    expect(resolveShortcut(keys({ phase: 'won', hasList: false, key: 'm', helpOpen: true }))).toEqual({ type: 'mute' })
  })

  it('ignores repeated confirms but keeps holding an arrow', () => {
    expect(resolveShortcut(keys({ key: 'Enter', repeat: true }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'a', phase: 'holdup', wasd: false, repeat: true }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'ArrowDown', repeat: true }))).toEqual({ type: 'move', delta: 3 })
  })
})

describe('cycleIndex', () => {
  const open = () => false

  it('walks a 3-column grid and wraps', () => {
    expect(cycleIndex(0, 3, 8, open)).toBe(3)
    expect(cycleIndex(1, -1, 8, open)).toBe(0)
    expect(cycleIndex(0, -1, 8, open)).toBe(7)
    expect(cycleIndex(7, 1, 4, open)).toBe(0)
  })

  it('skips disabled entries', () => {
    const disabled = (index: number) => index === 1 || index === 2
    expect(cycleIndex(0, 1, 4, disabled)).toBe(3)
  })
})

describe('typing and activatable targets', () => {
  it('treats text fields as typing and buttons as activatable', () => {
    expect(isTypingTarget({ tagName: 'INPUT', type: 'text' })).toBe(true)
    expect(isTypingTarget({ tagName: 'INPUT', type: 'file' })).toBe(false)
    expect(isTypingTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(isActivatableTarget({ tagName: 'BUTTON' })).toBe(true)
    expect(isActivatableTarget({ tagName: 'SPAN', closest: () => ({}) })).toBe(true)
    expect(isActivatableTarget({ tagName: 'SPAN', closest: () => null })).toBe(false)
  })
})

describe('battle speed shortcuts', () => {
  it('cycles speed with F and skips with K, including during enemy turns', () => {
    expect(resolveShortcut(keys({ key: 'f' }))).toEqual({ type: 'speed-cycle' })
    expect(resolveShortcut(keys({ key: 'k', phase: 'enemy', hasList: false }))).toEqual({ type: 'skip' })
    expect(resolveShortcut(keys({ key: 'f', phase: 'holdup' }))).toEqual({ type: 'speed-cycle' })
  })

  it('lets a held K repeat but not F', () => {
    expect(resolveShortcut(keys({ key: 'k', repeat: true }))).toEqual({ type: 'skip' })
    expect(resolveShortcut(keys({ key: 'f', repeat: true }))).toEqual({ type: 'none' })
  })

  it('ignores them off the battle screen, after the fight, and while typing', () => {
    expect(resolveShortcut(keys({ key: 'k', screen: 'home', phase: null }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'f', phase: 'won' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 'k', typing: true }))).toEqual({ type: 'none' })
  })
})

describe('auto-battle shortcut', () => {
  it('T toggles auto during any live battle phase, but not after it ends or on repeat', () => {
    expect(resolveShortcut(keys({ key: 't' }))).toEqual({ type: 'auto-toggle' })
    expect(resolveShortcut(keys({ key: 't', phase: 'enemy', hasList: false }))).toEqual({ type: 'auto-toggle' })
    expect(resolveShortcut(keys({ key: 't', phase: 'holdup' }))).toEqual({ type: 'auto-toggle' })
    expect(resolveShortcut(keys({ key: 't', phase: 'won' }))).toEqual({ type: 'none' })
    expect(resolveShortcut(keys({ key: 't', repeat: true }))).toEqual({ type: 'none' })
  })
})
