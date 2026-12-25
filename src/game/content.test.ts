import { describe, expect, it } from 'vitest'
import arenasJson from '../../content/arenas.json'
import encountersJson from '../../content/encounters.json'
import itemsJson from '../../content/items.json'
import partyJson from '../../content/party.json'
import personasJson from '../../content/personas.json'
import shadowsJson from '../../content/shadows.json'
import skillsJson from '../../content/skills.json'
import { CONTENT_HASH, CONTENT_VERSION, PARTY, SHADOWS, SKILLS } from './data'
import { canonicalize, fnv1a } from './hash'
import { P5_ART_INDEX, PERSONA_NAME_TO_SLOT } from './p5AssetIndex.generated'
import { ContentError, loadContent, type ContentFiles } from './schema'

const files: ContentFiles = {
  skills: skillsJson,
  party: partyJson,
  shadows: shadowsJson,
  personas: personasJson,
  items: itemsJson,
  encounters: encountersJson,
  arenas: arenasJson,
}

const art = {
  slots: new Set(Object.keys(P5_ART_INDEX)),
  personaNameToSlot: PERSONA_NAME_TO_SLOT,
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

describe('content pipeline', () => {
  it('loads shipped tables and keeps the battle content epoch', () => {
    const bundle = loadContent(files, art)
    expect(bundle.skills.length).toBeGreaterThan(40)
    expect(PARTY).toHaveLength(8)
    expect(SHADOWS.some((unit) => unit.id === 'satan')).toBe(true)
    expect(SKILLS.eiha.name).toBe('Eiha')
    expect(CONTENT_VERSION).toBe('sim-2')
    expect(SKILLS['me-patra']?.name).toBe('Me Patra')
    expect(SKILLS.makajama.ailment).toBe('forget')
    expect(SKILLS.famish.ailment).toBe('hunger')
    expect(CONTENT_HASH).toMatch(/^[0-9a-f]{8}$/)
  })

  it('keeps CONTENT_HASH stable for the same tables and changes when a field changes', () => {
    const again = fnv1a(canonicalize({
      version: CONTENT_VERSION,
      skills: loadContent(files, art).skills,
      party: loadContent(files, art).party,
      shadows: loadContent(files, art).shadows,
      personas: loadContent(files, art).personas,
      items: loadContent(files, art).items,
      encounters: loadContent(files, art).encounters,
      arenas: loadContent(files, art).arenas,
    }))
    expect(again).toBe(CONTENT_HASH)
    const mutated = clone(files)
    const skills = mutated.skills as { id: string; power: number }[]
    skills[0].power += 1
    const next = loadContent(mutated, art)
    const nextHash = fnv1a(canonicalize({
      version: CONTENT_VERSION,
      skills: next.skills,
      party: next.party,
      shadows: next.shadows,
      personas: next.personas,
      items: next.items,
      encounters: next.encounters,
      arenas: next.arenas,
    }))
    expect(nextHash).not.toBe(CONTENT_HASH)
  })

  it('names the file and field when a skill is invalid', () => {
    const mutated = clone(files)
    const skills = mutated.skills as { id: string; spCost: unknown }[]
    skills[0].spCost = 'free'
    expect(() => loadContent(mutated, art)).toThrow(ContentError)
    try {
      loadContent(mutated, art)
    } catch (error) {
      expect(error).toBeInstanceOf(ContentError)
      const fail = error as ContentError
      expect(fail.file).toBe('skills.json')
      expect(fail.field).toBe('[0].spCost')
      expect(fail.message).toMatch(/skills\.json:\[0\]\.spCost/)
    }
  })

  it('ships three distinct bounded arena scenes', () => {
    const arenas = loadContent(files, art).arenas
    expect(new Set(arenas.map((arena) => arena.scene3d.sky)).size).toBe(3)
    for (const arena of arenas) {
      expect(arena.scene3d.props.length).toBeGreaterThan(0)
      expect(arena.scene3d.props.length).toBeLessThanOrEqual(24)
    }
  })

  it('rejects invalid 3D arena data with a field path', () => {
    const mutated = clone(files)
    const arenas = mutated.arenas as { scene3d: { fog: { near: number; far: number }; props: unknown[] } }[]
    arenas[0].scene3d.fog.far = arenas[0].scene3d.fog.near
    expect(() => loadContent(mutated, art)).toThrow(/arenas\.json:\[0\]\.scene3d\.fog/)
    arenas[0].scene3d.fog.far = 24
    arenas[0].scene3d.props = Array(25).fill({ kind: 'pillar', x: 0, z: 0, color: '#ffffff' })
    expect(() => loadContent(mutated, art)).toThrow(/maximum 24 props/)
  })

  it('rejects a dangling skill id on a shadow', () => {
    const mutated = clone(files)
    const shadows = mutated.shadows as { skills: string[] }[]
    shadows[0].skills.push('not-a-skill')
    expect(() => loadContent(mutated, art)).toThrow(/shadows\.json:\[0\]\.skills\[\d+\]: unknown skill "not-a-skill"/)
  })

  it('rejects a missing art slot', () => {
    const mutated = clone(files)
    const party = mutated.party as { id: string }[]
    party[0].id = 'oracle'
    expect(() => loadContent(mutated, art)).toThrow(/party\.json:\[0\]\.id: art slot "party\.oracle\.sprite"/)
  })
})
