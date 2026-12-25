/** Keyboard actions shared by the shortcut resolver and Settings. */
export const DEFAULT_BINDINGS = {
  attack: '1', gun: '2', 'down-shot': '3', persona: '4', item: '5', guard: '6', baton: '7', escape: '8',
  confirm: 'Enter', back: 'Escape', inspect: 'i', speed: 'f', skip: 'k', auto: 't', mute: 'm', help: 'h',
  'all-out': 'a', spare: 's',
} as const
export type BindingAction = keyof typeof DEFAULT_BINDINGS
export type Keybindings = Record<BindingAction, string>
export const BINDING_ACTIONS = Object.keys(DEFAULT_BINDINGS) as BindingAction[]

export function normalizeBindingKey(key: string): string {
  if (key === 'Esc') return 'Escape'
  return key.length === 1 ? key.toLowerCase() : key
}

const RESERVED = new Set([' ', 'Space', 'Backspace', 'Tab', '?', 'w', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])
export function bindingError(bindings: Keybindings, action: BindingAction, rawKey: string): string | null {
  const key = normalizeBindingKey(rawKey)
  if (key.length !== 1 && key !== 'Enter' && key !== 'Escape') return 'Choose a letter, number, Enter, or Escape.'
  if (RESERVED.has(key)) return `${key === ' ' ? 'Space' : key} is reserved for navigation.`
  const owner = BINDING_ACTIONS.find((id) => id !== action && bindings[id] === key)
  return owner ? `${key} is already assigned to ${owner.replaceAll('-', ' ')}.` : null
}

export function normalizeBindings(value: unknown): Keybindings {
  const result: Keybindings = { ...DEFAULT_BINDINGS }
  if (!value || typeof value !== 'object') return result
  const raw = value as Record<string, unknown>
  // A complete validated map can contain swaps performed via a spare key.
  // Validate it against itself before falling back to repair partial/corrupt data.
  if (BINDING_ACTIONS.every((action) => typeof raw[action] === 'string')) {
    const saved = Object.fromEntries(BINDING_ACTIONS.map((action) => [action, normalizeBindingKey(raw[action] as string)])) as Keybindings
    if (BINDING_ACTIONS.every((action) => !bindingError(saved, action, saved[action]))) return saved
  }
  for (const action of BINDING_ACTIONS) {
    const key = raw[action]
    if (typeof key === 'string' && !bindingError(result, action, key)) result[action] = normalizeBindingKey(key)
  }
  return result
}

/** Translate active bindings to the legacy resolver's keys. Disabled defaults stay disabled. */
export function resolveBoundKey(key: string, bindings: Keybindings): string {
  const normalized = normalizeBindingKey(key)
  const action = BINDING_ACTIONS.find((id) => bindings[id] === normalized)
  if (action) return DEFAULT_BINDINGS[action]
  if (BINDING_ACTIONS.some((id) => DEFAULT_BINDINGS[id] === normalized)) return ''
  return key
}

export function bindingForHint(hint: string, bindings: Keybindings): string {
  const action = BINDING_ACTIONS.find((id) => DEFAULT_BINDINGS[id].toLowerCase() === hint.toLowerCase() || (hint === 'Esc' && id === 'back'))
  return action ? bindings[action] : hint
}
