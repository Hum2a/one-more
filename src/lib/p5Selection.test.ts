import { find } from '@hum2a/persona5-assets'
import spritesSource from '../components/Sprites.tsx?raw'
import { describe, expect, it } from 'vitest'
import { JOKER_PERSONAS, PARTY, SHADOWS } from '../game/data'
import { ART_SELECTION, AUDIO_SELECTION, CATEGORY_REQUIRED, MESH_SELECTION, TEXTURE_SELECTION, findModelForName, MAX_BYTES, MODEL_SELECTION, MODEL_TARGETS, PERSONA_NAME_TO_SLOT, SELECTION } from '../../scripts/p5-selection.mjs'
import { artPullPlan, artPullPlanFromEnv } from '../../scripts/p5-assets-policy.mjs'
import { MAX_UNCOMPRESSED_BYTES, MAX_ZIP_ENTRIES, pickStillFromFiles, scoreStillPath } from '../../scripts/p5-model-still.mjs'
import { indexBlock, isRegularFile, missingArtFiles, nullSlotCount, quotedArtPaths, quotedOptionalPaths, shippedArtStatus } from '../../scripts/require-shipped-art.mjs'

describe('licensed art selection', () => {
  it('points every slot at a real file under the size cap', () => {
    const slots = new Set<string>()
    const assetIds = new Set<string>()
    for (const pick of SELECTION) {
      expect(slots.has(pick.slot), pick.slot).toBe(false)
      expect(assetIds.has(pick.assetId), pick.assetId).toBe(false)
      slots.add(pick.slot)
      assetIds.add(pick.assetId)
      const entry = find(pick.assetId)
      expect(entry, `${pick.slot} → ${pick.assetId}`).toBeTruthy()
      expect(entry?.type).toBe(pick.kind === 'model' ? 'model' : 'art')
      expect(entry!.bytes).toBeLessThanOrEqual(MAX_BYTES)
      expect(entry!.bytes).toBeGreaterThan(0)
    }
    expect(ART_SELECTION.length).toBeGreaterThan(0)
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

  it('covers every in-game Shadow and Persona with a still or a model zip', () => {
    expect(findModelForName('Jack Frost')?.id).toBeTruthy()
    expect(findModelForName('Slime')?.id).toBeTruthy()
    expect(findModelForName('Satan')?.id).toBeTruthy()
    expect(findModelForName('Zorro')).toBeNull()
    expect(findModelForName('Pixie')).toBeNull()
    const slots = new Set(SELECTION.map((pick) => pick.slot))
    expect(slots.has('shadow.jack-frost')).toBe(true)
    expect(MODEL_SELECTION.some((pick) => pick.slot === 'shadow.jack-frost')).toBe(true)
    expect(PERSONA_NAME_TO_SLOT['Jack Frost']).toBe('shadow.jack-frost')
    expect(PERSONA_NAME_TO_SLOT.Mercurius).toBe('persona.mercurius')
    expect(slots.has('persona.mercurius')).toBe(true)
    for (const persona of JOKER_PERSONAS) {
      const slot = PERSONA_NAME_TO_SLOT[persona.name]
      expect(slot, persona.name).toBeTruthy()
      expect(slots.has(slot!)).toBe(true)
    }
    for (const member of PARTY) {
      if (!member.persona) continue
      const slot = PERSONA_NAME_TO_SLOT[member.persona]
      expect(slot, member.persona).toBeTruthy()
      expect(slots.has(slot!)).toBe(true)
    }
    for (const shadow of SHADOWS) {
      expect(slots.has(`shadow.${shadow.id}`), shadow.id).toBe(true)
      const personaSlot = PERSONA_NAME_TO_SLOT[shadow.name]
      expect(personaSlot, shadow.name).toBe(`shadow.${shadow.id}`)
    }
    for (const target of MODEL_TARGETS) {
      expect(target.names.some((name) => findModelForName(name)), target.slot).toBe(true)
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

describe('optional pipeline categories', () => {
  it('ships selection configs for mesh, audio and textures without requiring package files', () => {
    expect(CATEGORY_REQUIRED.art).toBe(true)
    expect(CATEGORY_REQUIRED.audio).toBe(false)
    expect(CATEGORY_REQUIRED.mesh).toBe(false)
    expect(CATEGORY_REQUIRED.texture).toBe(false)
    expect(AUDIO_SELECTION.some((pick) => pick.slot === 'sfx.hit')).toBe(true)
    expect(AUDIO_SELECTION.some((pick) => pick.slot === 'music.battle')).toBe(true)
    expect(MESH_SELECTION.some((pick) => pick.slot === 'mesh.shadow.slime')).toBe(true)
    expect(MESH_SELECTION.some((pick) => pick.slot === 'mesh.env.leblanc')).toBe(true)
    expect(TEXTURE_SELECTION.some((pick) => pick.slot === 'tex.env.battle')).toBe(true)
    const slots = new Set(AUDIO_SELECTION.map((pick) => pick.slot))
    expect(slots.size).toBe(AUDIO_SELECTION.length)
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
      '  Mercurius: null,',
      '}',
    ].join('\n')
    expect(shippedArtStatus(ready)).toEqual({ empty: 0, filled: 1 })
    expect(quotedArtPaths(ready)).toEqual(['p5/opt/party-joker-portrait.webp'])
    expect(missingArtFiles(quotedArtPaths(ready), () => false)).toEqual(['p5/opt/party-joker-portrait.webp'])
    expect(missingArtFiles(quotedArtPaths(ready), () => true)).toEqual([])
  })

  it('refuses to scan the whole file when the index markers are missing', () => {
    expect(() => indexBlock('export const PERSONA_NAME_TO_SLOT = { Mercurius: null, }\n')).toThrow(/P5_ART_INDEX/)
  })

  it('allows empty optional slots and still checks filled optional paths', () => {
    const source = [
      'export const P5_MESH_INDEX = {',
      "  'mesh.env.leblanc': null,",
      '}',
      'export const P5_MESH_AVAILABLE = false',
      'export const P5_AUDIO_INDEX = {',
      "  'sfx.hit': 'p5/audio/sfx-hit.ogg',",
      '}',
      'export const P5_AUDIO_AVAILABLE = true',
      'export const P5_TEXTURE_INDEX = {',
      "  'tex.env.battle': null,",
      '}',
      'export const P5_TEXTURE_AVAILABLE = false',
    ].join('\n')
    expect(quotedOptionalPaths(source)).toEqual(['p5/audio/sfx-hit.ogg'])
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

describe('model zip still picker', () => {
  it('prefers a preview or albedo file over a normal map', () => {
    expect(scoreStillPath('Jack Frost/preview.png', 'Jack Frost'))
      .toBeGreaterThan(scoreStillPath('Jack Frost/body_n.png', 'Jack Frost'))
    expect(pickStillFromFiles([
      'Jack Frost/body_n.png',
      'Jack Frost/preview.png',
      'Jack Frost/body_alb.png',
    ], 'Jack Frost')).toBe('Jack Frost/preview.png')
    expect(MAX_ZIP_ENTRIES).toBeGreaterThan(0)
    expect(MAX_UNCOMPRESSED_BYTES).toBeGreaterThan(MAX_BYTES)
  })
})
