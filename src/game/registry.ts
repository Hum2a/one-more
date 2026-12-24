import arenasJson from '../../content/arenas.json'
import encountersJson from '../../content/encounters.json'
import itemsJson from '../../content/items.json'
import partyJson from '../../content/party.json'
import personasJson from '../../content/personas.json'
import shadowsJson from '../../content/shadows.json'
import skillsJson from '../../content/skills.json'
import { P5_ART_INDEX, PERSONA_NAME_TO_SLOT } from './p5AssetIndex.generated'
import { canonicalize, fnv1a } from './hash'
import { loadContent, type ArenaDef, type ContentBundle, type ItemDef, type PersonaDef, type Skill, type UnitDef } from './schema'

/** Human roster epoch stamped onto battles. Bump when a replay should refuse old content. */
export const CONTENT_VERSION = 'roster-1'

const ART = {
  slots: new Set(Object.keys(P5_ART_INDEX)),
  personaNameToSlot: PERSONA_NAME_TO_SLOT,
}

export const CONTENT: ContentBundle = loadContent({
  skills: skillsJson,
  party: partyJson,
  shadows: shadowsJson,
  personas: personasJson,
  items: itemsJson,
  encounters: encountersJson,
  arenas: arenasJson,
}, ART)

/** Stable hash of the validated tables. Changes when any content field changes. */
export const CONTENT_HASH = fnv1a(canonicalize({
  version: CONTENT_VERSION,
  skills: CONTENT.skills,
  party: CONTENT.party,
  shadows: CONTENT.shadows,
  personas: CONTENT.personas,
  items: CONTENT.items,
  encounters: CONTENT.encounters,
  arenas: CONTENT.arenas,
}))

export const SKILLS: Record<string, Skill> = Object.fromEntries(CONTENT.skills.map((skill) => [skill.id, skill]))
export const PARTY: UnitDef[] = CONTENT.party
export const SHADOWS: UnitDef[] = CONTENT.shadows
export const JOKER_PERSONAS: PersonaDef[] = CONTENT.personas
export const ITEMS: ItemDef[] = CONTENT.items
export const ARENAS: ArenaDef[] = CONTENT.arenas
export const WAVE_TIERS: string[][] = CONTENT.encounters.waveTiers
export const QUICK_SHADOW_POOL: string[] = CONTENT.encounters.quickPool
export const BOSS_IDS: string[] = CONTENT.encounters.bosses

export const PARTY_BY_ID = Object.fromEntries(PARTY.map((unit) => [unit.id, unit]))
export const SHADOW_BY_ID = Object.fromEntries(SHADOWS.map((unit) => [unit.id, unit]))
export const PERSONA_BY_ID = Object.fromEntries(JOKER_PERSONAS.map((persona) => [persona.id, persona]))
