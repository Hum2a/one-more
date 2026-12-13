import { describe, expect, it, vi } from 'vitest'

vi.mock('../game/p5AssetIndex.generated', () => ({
  P5_ART_INDEX: {
    'party.joker.sprite': 'p5/opt/party-joker-sprite.webp',
    'party.skull.sprite': null,
    'party.joker.portrait': 'p5/opt/party-joker-portrait.webp',
    'party.skull.portrait': null,
    'party.joker.allOut': 'p5/opt/party-joker-allOut.webp',
    'party.skull.allOut': null,
    'persona.arsene': 'p5/opt/persona-arsene.webp',
    'persona.mercurius': 'p5/opt/persona-mercurius.webp',
    'persona.carmen': null,
    'shadow.cendrillon': 'p5/opt/shadow-cendrillon.webp',
    'ui.titleBg': 'p5/opt/ui-titleBg.webp',
    'ui.menuBg': null,
    'ui.victory': null,
    'ui.battleBg': 'p5/opt/ui-battleBg.webp',
    'shadow.jack-frost': 'p5/opt/shadow-jack-frost.webp',
  } as Record<string, string | null>,
  P5_ART_AVAILABLE: true,
  PERSONA_NAME_TO_SLOT: {
    'Arsène': 'persona.arsene',
    Carmen: 'persona.carmen',
    Mercurius: 'persona.mercurius',
    Cendrillon: 'shadow.cendrillon',
    'Jack Frost': 'shadow.jack-frost',
  },
}))

import {
  partyPortraitSlot,
  partySpriteSlot,
  personaArtSlot,
  publicAssetUrl,
  resolveAllOutArt,
  resolveArtSlot,
  resolvePartyPortrait,
  resolvePartySprite,
  resolvePersonaArt,
  resolveShadowArt,
  resolveUiArt,
} from './p5Art'

describe('p5Art resolution', () => {
  it('resolves a pulled party portrait and leaves a null slot empty', () => {
    expect(partyPortraitSlot('joker')).toBe('party.joker.portrait')
    expect(resolvePartyPortrait('joker')).toMatch(/p5\/opt\/party-joker-portrait\.webp$/)
    expect(resolvePartyPortrait('skull')).toBeNull()
    expect(partyPortraitSlot('not-a-thief')).toBeNull()
    expect(resolveArtSlot(null)).toBeNull()
  })

  it('resolves battle sprites separately from portraits', () => {
    expect(partySpriteSlot('joker')).toBe('party.joker.sprite')
    expect(resolvePartySprite('joker')).toMatch(/party-joker-sprite\.webp$/)
    expect(resolvePartySprite('skull')).toBeNull()
  })

  it('maps Persona names to art slots and leaves manifest gaps empty', () => {
    expect(personaArtSlot('Arsène')).toBe('persona.arsene')
    expect(resolvePersonaArt('Arsène')).toMatch(/persona-arsene\.webp$/)
    expect(personaArtSlot('Mercurius')).toBe('persona.mercurius')
    expect(resolvePersonaArt('Mercurius')).toMatch(/persona-mercurius\.webp$/)
    expect(personaArtSlot('Cendrillon')).toBe('shadow.cendrillon')
    expect(resolvePersonaArt('Carmen')).toBeNull()
    expect(resolvePersonaArt(undefined)).toBeNull()
  })

  it('resolves Shadow art only when the index lists that id', () => {
    expect(resolveShadowArt('jack-frost')).toMatch(/shadow-jack-frost\.webp$/)
    expect(resolveShadowArt('cendrillon')).toMatch(/shadow-cendrillon\.webp$/)
    expect(resolveShadowArt('pixie')).toBeNull()
  })

  it('maps Jack Frost persona names onto the Shadow still from the model zip', () => {
    expect(personaArtSlot('Jack Frost')).toBe('shadow.jack-frost')
    expect(resolvePersonaArt('Jack Frost')).toMatch(/shadow-jack-frost\.webp$/)
  })

  it('picks All-Out art preferring the requested thief then any available card', () => {
    expect(resolveAllOutArt(['skull', 'joker'])).toMatch(/party-joker-allOut\.webp$/)
    expect(resolveAllOutArt(['joker'])).toMatch(/party-joker-allOut\.webp$/)
    expect(resolveUiArt('titleBg')).toMatch(/ui-titleBg\.webp$/)
    expect(resolveUiArt('battleBg')).toMatch(/ui-battleBg\.webp$/)
    expect(resolveUiArt('victory')).toBeNull()
  })

  it('joins public asset paths without doubling slashes', () => {
    const url = publicAssetUrl('p5/opt/x.webp')
    expect(url.endsWith('p5/opt/x.webp')).toBe(true)
    expect(url.includes('//p5')).toBe(false)
  })
})
