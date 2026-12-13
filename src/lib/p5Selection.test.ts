import { find } from '@hum2a/persona5-assets'
import spritesSource from '../components/Sprites.tsx?raw'
import { describe, expect, it } from 'vitest'
import { JOKER_PERSONAS, PARTY, SHADOWS } from '../game/data'
import { MAX_BYTES, PERSONA_NAME_TO_SLOT, SELECTION } from '../../scripts/p5-selection.mjs'
import { artPullPlan, artPullPlanFromEnv } from '../../scripts/p5-assets-policy.mjs'
import { indexBlock, isRegularFile, missingArtFiles, nullSlotCount, quotedArtPaths, shippedArtStatus } from '../../scripts/require-shipped-art.mjs'

describe('licensed art selection', () => {
  it('points every slot at a real art file under the size cap', () => {
    const slots = new Set<string>()
    const assetIds = new Set<string>()
    for (const pick of SELECTION) {
      expect(slots.has(pick.slot), pick.slot).toBe(false)
      expect(assetIds.has(pick.assetId), pick.assetId).toBe(false)
      slots.add(pick.slot)
      assetIds.add(pick.assetId)
      const entry = find(pick.assetId)
      expect(entry, `${pick.slot} → ${pick.assetId}`).toBeTruthy()
      expect(entry?.type).toBe('art')
      expect(entry!.bytes).toBeLessThanOrEqual(MAX_BYTES)
      expect(entry!.bytes).toBeGreaterThan(0)
    }
  })

  it('covers every Phantom Thief sprite, portrait, and All-Out card', () => {
    const slots = new Set(SELECTION.map((pick) => pick.slot))
    for (const member of PARTY) {
      expect(slots.has(`party.${member.id}.sprite`)).toBe(true)
      expect(slots.has(`party.${member.id}.portrait`)).toBe(true)
      expect(slots.has(`party.${member.id}.allOut`)).toBe(true)
      if (member.persona) {
        const personaSlot = PERSONA_NAME_TO_SLOT[member.persona]
        if (personaSlot) expect(slots.has(personaSlot)).toBe(true)
      }
    }
    for (const kind of ['titleBg', 'menuBg', 'victory', 'battleBg']) {
      expect(slots.has(`ui.${kind}`)).toBe(true)
    }
  })

  it('records Personas and Shadows that have no still instead of a stand-in', () => {
    for (const name of ['Zorro', 'Pixie', "Jack-o'-Lantern", 'Silky', 'Berith', 'Archangel']) {
      expect(PERSONA_NAME_TO_SLOT[name]).toBeNull()
    }
    for (const persona of JOKER_PERSONAS) {
      expect(persona.name in PERSONA_NAME_TO_SLOT).toBe(true)
    }
    const slots = new Set(SELECTION.map((pick) => pick.slot))
    for (const shadow of SHADOWS) {
      expect(slots.has(`shadow.${shadow.id}`)).toBe(false)
    }
  })

  it('does not draw characters in the sprite component', () => {
    expect(spritesSource.includes('<svg')).toBe(false)
    expect(spritesSource.includes('<path')).toBe(false)
  })
})

describe('art pull policy', () => {
  it('pulls when a key is present', () => {
    expect(artPullPlan({ hasKey: true, allowMissing: false, ci: true, required: true })).toBe('pull')
  })

  it('fails a CI or required build that has no key', () => {
    expect(artPullPlan({ hasKey: false, allowMissing: false, ci: true, required: false })).toBe('fail')
    expect(artPullPlan({ hasKey: false, allowMissing: true, ci: false, required: true })).toBe('fail')
  })

  it('allows empty frames for local builds and for dev even in CI', () => {
    expect(artPullPlan({ hasKey: false, allowMissing: false, ci: false, required: false })).toBe('empty')
    expect(artPullPlan({ hasKey: false, allowMissing: true, ci: true, required: false })).toBe('empty')
  })

  it('treats padded or mixed-case CI and required flags as on', () => {
    expect(artPullPlanFromEnv({ CI: 'True' }, [])).toBe('fail')
    expect(artPullPlanFromEnv({ CI: ' true ' }, [])).toBe('fail')
    expect(artPullPlanFromEnv({ CI: 'true' }, ['--allow-missing'])).toBe('empty')
    expect(artPullPlanFromEnv({ P5_ASSETS_REQUIRED: ' YES ' }, ['--allow-missing'])).toBe('fail')
  })
})

describe('deploy art gate', () => {
  it('counts empty index slots and ignores Persona names with no still', () => {
    const empty = "export const P5_ART_INDEX = {\n  'party.joker.portrait': null,\n}\nexport const P5_ART_AVAILABLE = false\n"
    expect(nullSlotCount(empty)).toBe(1)
    expect(shippedArtStatus(empty)).toEqual({ empty: 1, filled: 0 })
    const ready = [
      'export const P5_ART_INDEX = {',
      "  'party.joker.portrait': 'p5/opt/party-joker-portrait.webp',",
      '}',
      'export const P5_ART_AVAILABLE = true',
      'export const PERSONA_NAME_TO_SLOT = {',
      '  Zorro: null,',
      '}',
    ].join('\n')
    expect(shippedArtStatus(ready)).toEqual({ empty: 0, filled: 1 })
    expect(quotedArtPaths(ready)).toEqual(['p5/opt/party-joker-portrait.webp'])
    expect(missingArtFiles(quotedArtPaths(ready), () => false)).toEqual(['p5/opt/party-joker-portrait.webp'])
    expect(missingArtFiles(quotedArtPaths(ready), () => true)).toEqual([])
  })

  it('refuses to scan the whole file when the index markers are missing', () => {
    expect(() => indexBlock('export const PERSONA_NAME_TO_SLOT = { Zorro: null, }\n')).toThrow(/P5_ART_INDEX/)
  })

  it('accepts a real file and rejects a directory or a missing path', () => {
    const pathOf = (relative: string) => nativeFilePath(new URL(relative, import.meta.url).pathname)
    expect(isRegularFile(pathOf('../../package.json'))).toBe(true)
    expect(isRegularFile(pathOf('../../scripts'))).toBe(false)
    expect(isRegularFile(pathOf('../../scripts/no-such-art.webp'))).toBe(false)
    expect(nativeFilePath('/C:/repo/package.json')).toBe('C:/repo/package.json')
    expect(nativeFilePath('/repo/package.json')).toBe('/repo/package.json')
  })
})

function nativeFilePath(pathname: string) {
  const path = decodeURIComponent(pathname)
  return /^\/[A-Za-z]:\//.test(path) ? path.slice(1) : path
}
