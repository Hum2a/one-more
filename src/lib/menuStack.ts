import type { Action } from '../engine'
import type { Menu, Pending } from '../ui/types'

/** Main command menu plus every nested battle list. Targeting is `pending`, not a menu id. */
export type MenuId = Menu

export interface LastChoice {
  skillId?: string
  itemId?: string
}

export interface ConfirmPrompt {
  title: string
  body: string
  action: Action
}

export interface MenuMachine {
  stack: MenuId[]
  pending: Pending | null
  confirm: ConfirmPrompt | null
  lastByActor: Record<string, LastChoice>
}

export function emptyMenu(): MenuMachine {
  return { stack: ['main'], pending: null, confirm: null, lastByActor: {} }
}

export function currentMenu(machine: MenuMachine): MenuId {
  return machine.stack[machine.stack.length - 1] ?? 'main'
}

export function canGoBack(machine: MenuMachine): boolean {
  return machine.confirm != null || machine.pending != null || machine.stack.length > 1
}

/** Open a submenu from main. Replaces a sibling submenu instead of nesting them. */
export function pushMenu(machine: MenuMachine, menu: MenuId): MenuMachine {
  if (menu === 'main') return { ...machine, stack: ['main'], pending: null, confirm: null }
  const base = machine.stack[0] === 'main' ? ['main'] as MenuId[] : ['main'] as MenuId[]
  return { ...machine, stack: [...base, menu], pending: null, confirm: null }
}

export function setPending(machine: MenuMachine, pending: Pending | null): MenuMachine {
  return { ...machine, pending, confirm: null }
}

export function remember(machine: MenuMachine, actorId: string, choice: LastChoice): MenuMachine {
  const previous = machine.lastByActor[actorId] ?? {}
  return {
    ...machine,
    lastByActor: { ...machine.lastByActor, [actorId]: { ...previous, ...choice } },
  }
}

export function lastChoice(machine: MenuMachine, actorId: string): LastChoice | undefined {
  return machine.lastByActor[actorId]
}

export function askConfirm(machine: MenuMachine, prompt: ConfirmPrompt): MenuMachine {
  return { ...machine, confirm: prompt }
}

/**
 * One step back: dismiss confirm, then targeting, then the submenu.
 * Returns the same object when already on main with nothing queued.
 */
export function goBack(machine: MenuMachine): MenuMachine {
  if (machine.confirm) return { ...machine, confirm: null }
  if (machine.pending) return { ...machine, pending: null }
  if (machine.stack.length > 1) {
    return { ...machine, stack: machine.stack.slice(0, -1), pending: null, confirm: null }
  }
  return machine
}

/** After a committed action the queue is empty and the menu is main. */
export function resetMenu(machine: MenuMachine): MenuMachine {
  return { ...machine, stack: ['main'], pending: null, confirm: null }
}

export function fromFields(menu: MenuId, pending: Pending | null, extra?: Partial<MenuMachine>): MenuMachine {
  const stack: MenuId[] = menu === 'main' ? ['main'] : ['main', menu]
  return { stack, pending, confirm: extra?.confirm ?? null, lastByActor: extra?.lastByActor ?? {} }
}

export type RiskyKind = 'escape' | 'item' | 'down-shot'

export function riskyKind(action: Action): RiskyKind | null {
  if (action.type === 'escape') return 'escape'
  if (action.type === 'item') return 'item'
  if (action.type === 'down-shot') return 'down-shot'
  return null
}

export function confirmCopy(kind: RiskyKind): { title: string; body: string } {
  if (kind === 'escape') {
    return { title: 'Escape?', body: 'Running is a gamble. Fail and the shadows take a free turn.' }
  }
  if (kind === 'item') {
    return { title: 'Use this item?', body: 'Consumables are spent as soon as the command resolves.' }
  }
  return { title: 'Down Shot?', body: 'One guaranteed knockdown for the battle. It also spends ammo.' }
}
