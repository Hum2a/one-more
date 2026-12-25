import type { Phase } from '../engine'
import type { Menu, Screen } from '../ui/types'

/** Main command row, in the same order as the on-screen grid. Digits 1–8. */
export const MAIN_COMMANDS = ['attack', 'gun', 'down-shot', 'persona', 'item', 'guard', 'baton', 'escape'] as const
export type MainCommand = (typeof MAIN_COMMANDS)[number]

export const COMMAND_HINT: Record<MainCommand, string> = {
  attack: '1',
  gun: '2',
  'down-shot': '3',
  persona: '4',
  item: '5',
  guard: '6',
  baton: '7',
  escape: '8',
}

export interface CommandFlags {
  playerTurn: boolean
  ammo: number
  downShotUsed: boolean
  oneMore: boolean
  escapeChance: number
}

/** Mirrors the disabled state of the command buttons. No combat rules live here. */
export function commandAvailability(flags: CommandFlags): Record<MainCommand, boolean> {
  const turn = flags.playerTurn
  return {
    attack: turn,
    gun: turn && flags.ammo > 0,
    'down-shot': turn && flags.ammo > 0 && !flags.downShotUsed,
    persona: turn,
    item: turn,
    guard: turn,
    baton: turn && flags.oneMore,
    escape: turn && flags.escapeChance > 0,
  }
}

export interface ListShape {
  hasList: boolean
  cols: number
  tabCycles: boolean
  wasd: boolean
}

export function listShape(input: {
  screen: Screen
  phase: Phase | null
  menu: Menu
  pending: boolean
}): ListShape {
  const none: ListShape = { hasList: false, cols: 1, tabCycles: false, wasd: false }
  if (input.screen === 'home' || input.screen === 'settings' || input.screen === 'codex' || input.screen === 'bestiary' || input.screen === 'compendium' || input.screen === 'palace' || input.screen === 'mementos' || input.screen === 'challenge' || input.screen === 'profile' || input.screen === 'shop' || input.screen === 'hotseat' || input.screen === 'lobby' || input.screen === 'online' || input.screen === 'raid' || input.phase == null) return none
  if (input.screen === 'preview') return { hasList: true, cols: 1, tabCycles: false, wasd: true }
  if (input.phase === 'won' || input.phase === 'lost' || input.phase === 'escaped') return none
  if (input.phase === 'enemy') return none
  if (input.phase === 'holdup') return { hasList: true, cols: 1, tabCycles: true, wasd: false }
  if (input.pending || input.menu === 'baton') return { hasList: true, cols: 1, tabCycles: true, wasd: true }
  if (input.menu === 'skills' || input.menu === 'items') return { hasList: true, cols: 1, tabCycles: false, wasd: true }
  if (input.menu === 'main' && input.phase === 'player') return { hasList: true, cols: 3, tabCycles: false, wasd: true }
  return none
}

export type ShortcutIntent =
  | { type: 'none' }
  | { type: 'native' }
  | { type: 'mute' }
  | { type: 'help-open' }
  | { type: 'help-close' }
  | { type: 'inspect-close' }
  | { type: 'inspect' }
  | { type: 'move'; delta: number }
  | { type: 'confirm-item' }
  | { type: 'confirm-primary' }
  | { type: 'cancel' }
  | { type: 'command'; command: MainCommand }
  | { type: 'all-out' }
  | { type: 'spare' }
  | { type: 'menu' }
  | { type: 'speed-cycle' }
  | { type: 'skip' }
  | { type: 'auto-toggle' }

export interface ShortcutInput {
  key: string
  repeat: boolean
  /** Ctrl, Meta, or Alt. Shift is not a blocker. */
  mod: boolean
  shift: boolean
  typing: boolean
  composing: boolean
  /** Focus is already on a button or link, so Enter/Space should click it once. */
  activatable: boolean
  /** Focus is on a highlighted list row. Enter follows that screen's confirm, once. */
  onListItem: boolean
  /** Some other modal is open. Leave its keys alone. */
  blocked: boolean
  screen: Screen
  phase: Phase | null
  menu: Menu
  pending: boolean
  confirmOpen: boolean
  helpOpen: boolean
  inspectOpen: boolean
  teamReady: boolean
  oneMore: boolean
  hasList: boolean
  listCols: number
  tabCycles: boolean
  wasd: boolean
  commandEnabled: Record<MainCommand, boolean>
}

export const SHORTCUT_HELP: { keys: string; action: string }[] = [
  { keys: '1 – 8', action: 'Attack, Gun, Down Shot, Persona, Item, Guard, Baton Pass, Escape' },
  { keys: '↑ ↓ ← →', action: 'Move the highlight. WASD does the same, except during a Hold Up' },
  { keys: 'Enter / Space', action: 'Confirm the highlighted command, skill, item, target, or ally' },
  { keys: 'Esc / Backspace / Right-click', action: 'Back out of a list, cancel a target, or undo a queued command' },
  { keys: '← → / Tab', action: 'Cycle valid targets, or allies who can take a Baton Pass' },
  { keys: 'B', action: 'Open Baton Pass during One More' },
  { keys: 'A / S', action: 'Hold Up: All-Out Attack, or let them up. Esc does not spare' },
  { keys: 'I', action: 'Inspect the highlighted unit. Esc closes it' },
  { keys: 'F', action: 'Cycle battle speed: 1x, 2x, 4x, Instant' },
  { keys: 'K (hold)', action: 'Skip the current animation or enemy turn. Hold to keep skipping' },
  { keys: 'T', action: 'Toggle auto-battle. While it runs, T takes over at once' },
  { keys: 'M', action: 'Mute. On the results screen, M returns to the menu' },
  { keys: '? / H', action: 'Open or close this list' },
  { keys: 'Enter', action: 'Home: start with four thieves. Preview: begin. Results: rematch or the next wave' },
  { keys: 'Esc', action: 'Preview and results: menu. Also closes inspect and this list' },
]

interface TypingLike {
  tagName?: string
  type?: string
  isContentEditable?: boolean
  closest?: (selector: string) => unknown
}

function tagOf(target: unknown): TypingLike | null {
  if (!target || typeof target !== 'object') return null
  return target as TypingLike
}

/** True when the player is typing, so letters must not become shortcuts. */
export function isTypingTarget(target: unknown): boolean {
  const el = tagOf(target)
  if (!el) return false
  const tag = el.tagName?.toUpperCase()
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if (el.isContentEditable) return true
  if (tag === 'INPUT') {
    const type = (el.type || 'text').toLowerCase()
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color'].includes(type)
  }
  return false
}

/** Enter/Space on these controls should hit their own click handler once. */
export function isActivatableTarget(target: unknown): boolean {
  const el = tagOf(target)
  if (!el) return false
  const tag = el.tagName?.toUpperCase()
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true
  if (tag === 'INPUT') {
    const type = (el.type || '').toLowerCase()
    return ['button', 'submit', 'checkbox', 'radio', 'file', 'range'].includes(type)
  }
  return typeof el.closest === 'function' && !!el.closest('button, a, [role="button"]')
}

function token(key: string): string {
  if (key === ' ' || key === 'Spacebar') return 'Space'
  if (key === 'Esc') return 'Escape'
  return key.length === 1 ? key.toLowerCase() : key
}

function isEnded(phase: Phase | null): boolean {
  return phase === 'won' || phase === 'lost' || phase === 'escaped'
}

function moveAmount(input: ShortcutInput, key: string): number | null {
  if (!input.hasList) return null
  if (key === 'Tab') return input.tabCycles ? (input.shift ? -1 : 1) : null
  if (key === 'ArrowLeft') return -1
  if (key === 'ArrowRight') return 1
  if (key === 'ArrowUp') return -input.listCols
  if (key === 'ArrowDown') return input.listCols
  if (!input.wasd) return null
  if (key === 'a') return -1
  if (key === 'd') return 1
  if (key === 'w') return -input.listCols
  if (key === 's') return input.listCols
  return null
}

function confirm(input: ShortcutInput): ShortcutIntent {
  if (input.screen === 'home') return input.teamReady ? { type: 'confirm-primary' } : { type: 'none' }
  if (input.screen === 'preview' || isEnded(input.phase)) return { type: 'confirm-primary' }
  if (input.hasList) return { type: 'confirm-item' }
  return { type: 'none' }
}

function goBack(input: ShortcutInput, key: string): ShortcutIntent {
  if (key === 'Backspace' && (input.screen === 'home' || input.screen === 'preview' || isEnded(input.phase))) {
    return { type: 'none' }
  }
  if (key === 'Escape' && (input.screen === 'preview' || isEnded(input.phase))) return { type: 'menu' }
  if (input.phase === 'holdup') return { type: 'none' }
  if (input.confirmOpen || input.pending || input.menu === 'skills' || input.menu === 'items' || input.menu === 'baton') {
    return { type: 'cancel' }
  }
  return { type: 'none' }
}

function intentFor(input: ShortcutInput, key: string): ShortcutIntent {
  if (input.blocked || input.mod || input.composing) return { type: 'none' }
  if (input.typing) {
    const meta = input.screen === 'settings' || input.screen === 'codex' || input.screen === 'bestiary' || input.screen === 'compendium' || input.screen === 'palace' || input.screen === 'mementos' || input.screen === 'challenge' || input.screen === 'profile' || input.screen === 'shop' || input.screen === 'hotseat' || input.screen === 'lobby' || input.screen === 'online' || input.screen === 'raid'
    if (!(meta && (key === 'Escape'))) return { type: 'none' }
  }

  if (input.helpOpen) {
    if (key === 'Escape' || key === 'h' || key === '?') return { type: 'help-close' }
    if (key === 'm') return { type: 'mute' }
    if ((key === 'Enter' || key === 'Space') && input.activatable) return { type: 'native' }
    return { type: 'none' }
  }

  if (input.inspectOpen) {
    if (key === 'Escape' || key === 'i') return { type: 'inspect-close' }
    if (key === 'm') return isEnded(input.phase) ? { type: 'menu' } : { type: 'mute' }
    if (key === 'h' || key === '?') return { type: 'help-open' }
    if ((key === 'Enter' || key === 'Space') && input.activatable) return { type: 'native' }
    return { type: 'none' }
  }

  if ((key === 'Enter' || key === 'Space') && input.activatable && !input.onListItem) return { type: 'native' }

  if (key === 'm') return isEnded(input.phase) && input.screen === 'battle' ? { type: 'menu' } : { type: 'mute' }
  if (key === 'h' || key === '?') return { type: 'help-open' }
  if (input.screen === 'battle' && input.phase != null && !isEnded(input.phase)) {
    if (key === 'f') return { type: 'speed-cycle' }
    if (key === 'k') return { type: 'skip' }
    if (key === 't') return { type: 'auto-toggle' }
  }
  if (input.screen === 'shop') {
    if (key === 'Escape' || key === 'Backspace') return { type: 'menu' }
    return { type: 'none' }
  }
  if (input.phase === 'enemy') return { type: 'none' }

  if (input.screen === 'home') {
    if (key === 'Enter' || key === 'Space') return confirm(input)
    return { type: 'none' }
  }

  if (input.screen === 'settings' || input.screen === 'codex' || input.screen === 'bestiary' || input.screen === 'compendium' || input.screen === 'palace' || input.screen === 'mementos' || input.screen === 'challenge' || input.screen === 'profile' || input.screen === 'hotseat' || input.screen === 'lobby' || input.screen === 'online' || input.screen === 'raid') {
    if (key === 'Escape' || key === 'Backspace') return { type: 'menu' }
    if (key === 'Enter' || key === 'Space') return input.activatable ? { type: 'native' } : { type: 'none' }
    return { type: 'none' }
  }

  if (input.screen === 'preview') {
    if (key === 'Enter' || key === 'Space') return confirm(input)
    if (key === 'Escape' || key === 'Backspace') return goBack(input, key)
    if (key === 'i') return { type: 'inspect' }
    const delta = moveAmount(input, key)
    if (delta != null) return { type: 'move', delta }
    return { type: 'none' }
  }

  if (isEnded(input.phase)) {
    if (key === 'Enter' || key === 'Space') return confirm(input)
    if (key === 'Escape' || key === 'Backspace') return goBack(input, key)
    return { type: 'none' }
  }

  if (input.phase === 'holdup') {
    if (key === 'a') return { type: 'all-out' }
    if (key === 's') return { type: 'spare' }
    if (key === 'i') return { type: 'inspect' }
    if (key === 'Enter' || key === 'Space') return { type: 'confirm-item' }
    if (key === 'Escape' || key === 'Backspace') return { type: 'none' }
    const delta = moveAmount(input, key)
    if (delta != null) return { type: 'move', delta }
    return { type: 'none' }
  }

  if (input.phase !== 'player' || input.screen !== 'battle') return { type: 'none' }

  if (/^[1-8]$/.test(key) && input.menu === 'main' && !input.pending) {
    const command = MAIN_COMMANDS[Number(key) - 1]
    return input.commandEnabled[command] ? { type: 'command', command } : { type: 'none' }
  }
  if (key === 'b' && input.oneMore && input.commandEnabled.baton && !input.pending && input.menu !== 'baton') {
    return { type: 'command', command: 'baton' }
  }
  if (key === 'i') return { type: 'inspect' }
  if (key === 'Escape' || key === 'Backspace') return goBack(input, key)
  if (key === 'Enter' || key === 'Space') return confirm(input)
  const delta = moveAmount(input, key)
  if (delta != null) return { type: 'move', delta }
  return { type: 'none' }
}

/** Map one key to a session-level intent. Game rules stay in the engine and the click handlers. */
export function resolveShortcut(input: ShortcutInput): ShortcutIntent {
  const key = token(input.key)
  const intent = intentFor(input, key)
  if (input.repeat && intent.type !== 'move' && intent.type !== 'skip') return { type: 'none' }
  return intent
}

/** Step `delta` items through a list, wrapping and skipping disabled entries. */
export function cycleIndex(index: number, delta: number, count: number, isDisabled: (index: number) => boolean): number {
  if (count <= 0 || delta === 0) return 0
  const step = delta > 0 ? 1 : -1
  let cursor = ((index % count) + count) % count
  const hops = Math.abs(delta)
  for (let hop = 0; hop < hops; hop++) {
    let moved = false
    for (let guard = 0; guard < count; guard++) {
      cursor = (cursor + step + count) % count
      if (!isDisabled(cursor)) {
        moved = true
        break
      }
    }
    if (!moved) return ((index % count) + count) % count
  }
  return cursor
}
