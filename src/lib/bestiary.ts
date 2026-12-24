import { ELEMENT_LABEL, SHADOW_BY_ID, type Affinity, type Element } from '../game/data'
import type { Combatant } from '../engine'

export const BESTIARY_ELEMENTS = Object.keys(ELEMENT_LABEL) as Element[]

export type KnownAffinity = Affinity | 'neutral'
export type SpeciesMemory = Partial<Record<Element, KnownAffinity>>
export type Bestiary = Record<string, SpeciesMemory>

export const AFFINITY_MARK: Record<KnownAffinity, { letter: string; word: string }> = {
  weak: { letter: 'W', word: 'Weak' },
  resist: { letter: 'R', word: 'Resist' },
  null: { letter: 'N', word: 'Null' },
  repel: { letter: 'P', word: 'Repel' },
  drain: { letter: 'D', word: 'Drain' },
  neutral: { letter: '–', word: 'Neutral' },
}

export function emptyBestiary(): Bestiary {
  return {}
}

export function isKnownAffinity(value: unknown): value is KnownAffinity {
  return value === 'weak' || value === 'resist' || value === 'null' || value === 'repel' || value === 'drain' || value === 'neutral'
}

export function normalizeBestiary(value: unknown): Bestiary {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return emptyBestiary()
  const next: Bestiary = {}
  for (const [id, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof id !== 'string' || !id || !SHADOW_BY_ID[id]) continue
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
    const memory: SpeciesMemory = {}
    for (const element of BESTIARY_ELEMENTS) {
      const affinity = (raw as Record<string, unknown>)[element]
      if (isKnownAffinity(affinity)) memory[element] = affinity
    }
    if (Object.keys(memory).length > 0) next[id] = memory
  }
  return next
}

/** First discovery wins. Later hits of the same species keep the stored value. */
export function mergeSpecies(current: SpeciesMemory | undefined, incoming: SpeciesMemory): SpeciesMemory {
  const next: SpeciesMemory = { ...current }
  for (const element of BESTIARY_ELEMENTS) {
    const value = incoming[element]
    if (value && next[element] == null) next[element] = value
  }
  return next
}

export function mergeBestiary(current: Bestiary, incoming: Bestiary): Bestiary {
  const next: Bestiary = { ...current }
  for (const [id, memory] of Object.entries(incoming)) {
    next[id] = mergeSpecies(next[id], memory)
  }
  return next
}

export function memoryFromCombatant(unit: Combatant): SpeciesMemory {
  const memory: SpeciesMemory = {}
  for (const element of BESTIARY_ELEMENTS) {
    const value = unit.discovered[element]
    if (isKnownAffinity(value)) memory[element] = value
  }
  return memory
}

export function harvestBestiary(enemies: readonly Combatant[]): Bestiary {
  const next: Bestiary = {}
  for (const unit of enemies) {
    if (unit.side !== 'enemy') continue
    const memory = memoryFromCombatant(unit)
    if (Object.keys(memory).length === 0) continue
    next[unit.defId] = mergeSpecies(next[unit.defId], memory)
  }
  return next
}

/** Apply persistent knowledge onto a freshly created battle. Does not invent unknown affinities. */
export function applyBestiary(enemies: Combatant[], bestiary: Bestiary): Combatant[] {
  return enemies.map((unit) => {
    const known = bestiary[unit.defId]
    if (!known) return unit
    return { ...unit, discovered: { ...known, ...unit.discovered } }
  })
}

export function forgetSpecies(bestiary: Bestiary, defId: string): Bestiary {
  if (!(defId in bestiary)) return bestiary
  const next = { ...bestiary }
  delete next[defId]
  return next
}

export function speciesName(defId: string): string {
  return SHADOW_BY_ID[defId]?.name ?? defId
}
