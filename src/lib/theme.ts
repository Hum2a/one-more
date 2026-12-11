export type ThemeId = 'persona-5' | 'persona-3' | 'persona-4'

export const THEMES: { id: ThemeId; name: string; blurb: string; mark: string }[] = [
  { id: 'persona-5', name: 'Persona 5', blurb: 'Red, black and crooked angles', mark: '★' },
  { id: 'persona-3', name: 'Persona 3', blurb: 'Deep blue moonlight', mark: '☾' },
  { id: 'persona-4', name: 'Persona 4', blurb: 'Bright yellow TV static', mark: '☀' },
]

export const THEME_STORAGE_KEY = 'one-more:theme'

export function normalizeTheme(value: unknown): ThemeId {
  return value === 'persona-3' || value === 'persona-4' ? value : 'persona-5'
}

export function loadTheme(storage: Pick<Storage, 'getItem'> | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): ThemeId {
  try { return normalizeTheme(storage?.getItem(THEME_STORAGE_KEY)) } catch { return 'persona-5' }
}

export function saveTheme(theme: ThemeId, storage: Pick<Storage, 'setItem'> | undefined = typeof localStorage === 'undefined' ? undefined : localStorage) {
  try { storage?.setItem(THEME_STORAGE_KEY, theme) } catch { /* private mode etc. */ }
}
