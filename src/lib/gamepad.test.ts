import { describe, expect, it } from 'vitest'
import { DEFAULT_GAMEPAD_BINDINGS, gamepadBindingError, gamepadPrompt, normalizeGamepadBindings, readGamepadInputs } from './gamepad'

function pad(pressed: number[], axes = [0, 0]) {
  return { buttons: Array.from({ length: 16 }, (_, index) => ({ pressed: pressed.includes(index), touched: pressed.includes(index), value: pressed.includes(index) ? 1 : 0 })), axes } as Pick<Gamepad, 'buttons' | 'axes'>
}

describe('gamepad input mapping', () => {
  it('maps buttons, directions, and stick deadzone', () => {
    expect(readGamepadInputs(pad([0, 12]), DEFAULT_GAMEPAD_BINDINGS)).toEqual(['up', 'confirm'])
    expect(readGamepadInputs(pad([], [0.3, -0.7]), DEFAULT_GAMEPAD_BINDINGS)).toEqual(['up'])
    expect(readGamepadInputs(pad([], [0.3, 0.2]), DEFAULT_GAMEPAD_BINDINGS)).toEqual([])
  })
  it('rejects conflicts and restores saved remaps', () => {
    expect(gamepadBindingError(DEFAULT_GAMEPAD_BINDINGS, 'persona', 0)).toMatch(/assigned/)
    expect(gamepadBindingError(DEFAULT_GAMEPAD_BINDINGS, 'persona', 12)).toMatch(/reserved/)
    expect(normalizeGamepadBindings({ persona: 6, item: 6 }).persona).toBe(6)
  })
  it('preserves a complete swapped controller map on reload', () => {
    const swapped = { ...DEFAULT_GAMEPAD_BINDINGS, confirm: 1, back: 0 }
    expect(normalizeGamepadBindings(swapped)).toEqual(swapped)
    expect(readGamepadInputs(pad([1]), normalizeGamepadBindings(swapped))).toEqual(['confirm'])
  })
  it('adapts original text prompts to common controller layouts', () => {
    expect(gamepadPrompt(0, 'Xbox Wireless Controller')).toBe('A')
    expect(gamepadPrompt(0, 'Sony DualSense')).toBe('Cross')
    expect(gamepadPrompt(0, 'Nintendo Switch Pro Controller')).toBe('B')
  })
})
