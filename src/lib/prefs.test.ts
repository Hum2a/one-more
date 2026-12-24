import { describe, expect, it } from 'vitest'
import { defaultPrefs, normalizePrefs } from './prefs'

describe('prefs schema', () => {
  it('returns defaults for garbage input', () => {
    expect(normalizePrefs(null)).toEqual(defaultPrefs())
    expect(normalizePrefs({ textSize: 'huge', quality: 'ultra', language: 'jp', confirmActions: 'yes' })).toEqual(defaultPrefs())
  })

  it('keeps valid flags and drops unknown tips', () => {
    const next = normalizePrefs({
      confirmActions: false,
      rememberLastAction: false,
      recommendWeak: false,
      textSize: 'large',
      effectsOn: false,
      quality: 'low',
      language: 'en',
      tutorialDone: true,
      tipsSeen: ['weakness', 'not-a-tip', 'hold-up'],
    })
    expect(next.confirmActions).toBe(false)
    expect(next.textSize).toBe('large')
    expect(next.quality).toBe('low')
    expect(next.tipsSeen).toEqual(['weakness', 'hold-up'])
  })
})
