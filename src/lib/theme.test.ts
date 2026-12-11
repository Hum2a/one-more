import { describe, expect, it } from 'vitest'
import { loadTheme, normalizeTheme, saveTheme, THEME_STORAGE_KEY } from './theme'
import { resultCardLines, RESULT_CARD_SIZE } from './shareCard'

describe('themes', () => {
  it('normalises unknown values to Persona 5', () => {
    expect(normalizeTheme('persona-3')).toBe('persona-3')
    expect(normalizeTheme('persona-4')).toBe('persona-4')
    expect(normalizeTheme('nope')).toBe('persona-5')
    expect(normalizeTheme(null)).toBe('persona-5')
  })
  it('persists through storage', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value) },
    }
    saveTheme('persona-4', storage)
    expect(values.get(THEME_STORAGE_KEY)).toBe('persona-4')
    expect(loadTheme(storage)).toBe('persona-4')
  })
})

describe('result card', () => {
  it('summarises the battle at share-card size', () => {
    const lines = resultCardLines({
      outcome: 'VICTORY', modeLabel: 'Wave 3', party: ['Joker', 'Skull', 'Panther', 'Mona'],
      rounds: 4, damage: 1234, oneMores: 5, allOuts: 1, yenEarned: 2400, theme: 'persona-3',
    })
    expect(lines).toContain('VICTORY')
    expect(lines.some((line) => line.includes('¥2,400'))).toBe(true)
    expect(RESULT_CARD_SIZE).toEqual({ width: 1080, height: 1350 })
  })
})
