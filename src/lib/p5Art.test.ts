import { describe, expect, it, vi } from 'vitest'

vi.mock('../game/p5AssetIndex.generated', () => ({
  P5_ART_INDEX: {
    'party.joker.portrait': 'p5/opt/party-joker-portrait.webp',
    'party.skull.portrait': null,
    'party.joker.allOut': 'p5/opt/party-joker-allOut.webp',
    'party.skull.allOut': null,
    'persona.arsene': 'p5/opt/persona-arsene.webp',
    'persona.carmen': null,
    'ui.titleBg': 'p5/opt/ui-titleBg.webp',
    'ui.menuBg': null,
    'ui.victory': null,
  } as Record<string, string | null>,
  P5_ART_AVAILABLE: true,
}))

import {
  partyPortraitSlot,
  personaArtSlot,
  publicAssetUrl,
  resolveAllOutArt,
  resolveArtSlot,
  resolvePartyPortrait,
  resolvePersonaArt,
  resolveUiArt,
} from './p5Art'

describe('p5Art fallbacks', () => {
  it('resolves a pulled party portrait and falls back when the slot is null', () => {
    expect(partyPortraitSlot('joker')).toBe('party.joker.portrait')
    expect(resolvePartyPortrait('joker')).toMatch(/p5\/opt\/party-joker-portrait\.webp$/)
    expect(resolvePartyPortrait('skull')).toBeNull()
    expect(partyPortraitSlot('not-a-thief')).toBeNull()
    expect(resolveArtSlot(null)).toBeNull()
  })

  it('maps Persona names to art slots with SVG fallback for missing entries', () => {
    expect(personaArtSlot('Arsène')).toBe('persona.arsene')
    expect(resolvePersonaArt('Arsène')).toMatch(/persona-arsene\.webp$/)
    expect(personaArtSlot('Zorro')).toBeNull()
    expect(resolvePersonaArt('Zorro')).toBeNull()
    expect(resolvePersonaArt('Carmen')).toBeNull()
    expect(resolvePersonaArt(undefined)).toBeNull()
  })

  it('picks All-Out art preferring the requested thief then any available card', () => {
    expect(resolveAllOutArt(['skull', 'joker'])).toMatch(/party-joker-allOut\.webp$/)
    expect(resolveAllOutArt(['joker'])).toMatch(/party-joker-allOut\.webp$/)
    expect(resolveUiArt('titleBg')).toMatch(/ui-titleBg\.webp$/)
    expect(resolveUiArt('victory')).toBeNull()
  })

  it('joins public asset paths without doubling slashes', () => {
    const url = publicAssetUrl('p5/opt/x.webp')
    expect(url.endsWith('p5/opt/x.webp')).toBe(true)
    expect(url.includes('//p5')).toBe(false)
  })
})
