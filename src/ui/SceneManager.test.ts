import { describe, expect, it } from 'vitest'
import { transitionFor } from './SceneManager'

describe('scene transition registry', () => {
  it('chooses the configured transition for each major scene change', () => {
    expect(transitionFor('home', 'preview')).toBe('diagonal')
    expect(transitionFor('preview', 'battle')).toBe('shutter')
    expect(transitionFor('battle', 'results')).toBe('shatter')
    expect(transitionFor('results', 'shop')).toBe('shutter')
    expect(transitionFor('shop', 'results')).toBe('shatter')
    expect(transitionFor('settings', 'home')).toBe('fade')
  })
})
