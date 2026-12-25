import { BINDING_ACTIONS, type BindingAction } from './keybindings'

export type GamepadBindings = Record<BindingAction, number>
export const DEFAULT_GAMEPAD_BINDINGS: GamepadBindings = {
  attack: -1, gun: -1, 'down-shot': -1, persona: 2, item: 3, guard: 5, baton: 4, escape: -1,
  confirm: 0, back: 1, inspect: -1, speed: -1, skip: -1, auto: 8, mute: -1, help: 9,
  'all-out': -1, spare: -1,
}
export const GAMEPAD_BUTTONS = Array.from({ length: 16 }, (_, index) => index)
export function gamepadBindingError(bindings: GamepadBindings, action: BindingAction, button: number): string | null {
  if (button < -1 || button > 15 || !Number.isInteger(button)) return 'Choose a controller button.'
  if (button >= 12) return 'Directional buttons are reserved for navigation.'
  const owner = BINDING_ACTIONS.find((id) => id !== action && bindings[id] === button && button >= 0)
  return owner ? `Button ${button} is assigned to ${owner.replaceAll('-', ' ')}.` : null
}
export function normalizeGamepadBindings(value: unknown): GamepadBindings {
  const result = { ...DEFAULT_GAMEPAD_BINDINGS }
  if (!value || typeof value !== 'object') return result
  const raw = value as Record<string, unknown>
  if (BINDING_ACTIONS.every((action) => typeof raw[action] === 'number')) {
    const saved = Object.fromEntries(BINDING_ACTIONS.map((action) => [action, raw[action]])) as GamepadBindings
    if (BINDING_ACTIONS.every((action) => !gamepadBindingError(saved, action, saved[action]))) return saved
  }
  for (const action of BINDING_ACTIONS) {
    const button = raw[action]
    if (typeof button === 'number' && !gamepadBindingError(result, action, button)) result[action] = button
  }
  return result
}
export type GamepadInput = BindingAction | 'up' | 'down' | 'left' | 'right'
export function readGamepadInputs(pad: Pick<Gamepad, 'buttons' | 'axes'>, bindings: GamepadBindings, deadzone = 0.55): GamepadInput[] {
  const result: GamepadInput[] = []
  const pressed = (index: number) => pad.buttons[index]?.pressed === true
  const vertical = pad.axes[1] ?? 0
  const horizontal = pad.axes[0] ?? 0
  if (pressed(12) || vertical < -deadzone) result.push('up')
  if (pressed(13) || vertical > deadzone) result.push('down')
  if (pressed(14) || horizontal < -deadzone) result.push('left')
  if (pressed(15) || horizontal > deadzone) result.push('right')
  for (const action of BINDING_ACTIONS) if (bindings[action] >= 0 && pressed(bindings[action])) result.push(action)
  return result
}
export const GAMEPAD_PROMPTS: Record<number, string> = {
  0: 'Button 0 (south)', 1: 'Button 1 (east)', 2: 'Button 2 (west)', 3: 'Button 3 (north)',
  4: 'Left shoulder', 5: 'Right shoulder', 6: 'Left trigger', 7: 'Right trigger',
  8: 'Select', 9: 'Start', 10: 'Left stick', 11: 'Right stick',
}

export function gamepadPrompt(button: number, id: string): string {
  const name = id.toLowerCase()
  if (/playstation|dualshock|dualsense|sony/.test(name)) return ['Cross', 'Circle', 'Square', 'Triangle'][button] ?? GAMEPAD_PROMPTS[button] ?? `Button ${button}`
  if (/switch|nintendo|joy-con|pro controller/.test(name)) return ['B', 'A', 'Y', 'X'][button] ?? GAMEPAD_PROMPTS[button] ?? `Button ${button}`
  if (/xbox|xinput|microsoft/.test(name)) return ['A', 'B', 'X', 'Y'][button] ?? GAMEPAD_PROMPTS[button] ?? `Button ${button}`
  return GAMEPAD_PROMPTS[button] ?? `Button ${button}`
}
