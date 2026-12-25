import { wildcardSlots } from '../engine/bonds'
import { JOKER_PERSONAS, PERSONA_BY_ID, SHADOW_BY_ID, SHADOWS } from '../game/data'
import { personaFromShadow } from '../engine/combatants'
import { arcanaOf, RECALL_PRICING } from '../game/compendium-data'
import type { BattleState } from '../engine'

export function stockSize(cards: BattleState['recruited']): number {
  return 1 + cards.filter((card) => card.ownerDefId === 'joker').length
}
export function canRecall(id: string, owned: readonly string[], cards: BattleState['recruited'], yen: number, bondRank = 0): boolean {
  const cost = recallCost(id)
  return cost !== null && owned.includes(id) && !cards.some((card) => card.shadowId === id && card.ownerDefId === 'joker') && stockSize(cards) < wildcardSlots(bondRank) && yen >= cost
}

/** The roster is limited to entries backed by the validated, package-mapped Persona table. */
export const COMPENDIUM_IDS = [...new Set([...JOKER_PERSONAS.map((persona) => persona.id), ...SHADOWS.filter((shadow) => !shadow.boss).map((shadow) => shadow.id)])]
const KNOWN_IDS = new Set(COMPENDIUM_IDS)

export function normalizeCompendium(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && KNOWN_IDS.has(id)))]
}

export function compendiumCompletion(owned: readonly string[]): { owned: number; total: number } {
  return { owned: new Set(['arsene', ...owned.filter((id) => KNOWN_IDS.has(id))]).size, total: COMPENDIUM_IDS.length }
}

export function compendiumEntry(id: string, owned: readonly string[], stock: readonly string[]) {
  const persona = SHADOW_BY_ID[id] && !SHADOW_BY_ID[id].boss ? personaFromShadow(SHADOW_BY_ID[id]) : PERSONA_BY_ID[id]
  if (!persona) return null
  return {
    persona,
    arcana: arcanaOf(id),
    owned: id === 'arsene' || owned.includes(id),
    inStock: stock.includes(id),
    source: SHADOW_BY_ID[id] ? 'Negotiation' : 'Initial stock',
  }
}

/** Recall fee scales with the validated roster's combat stats. */
export function recallCost(id: string): number | null {
  const persona = SHADOW_BY_ID[id] && !SHADOW_BY_ID[id].boss ? personaFromShadow(SHADOW_BY_ID[id]) : PERSONA_BY_ID[id]
  if (!persona || !SHADOW_BY_ID[id] || SHADOW_BY_ID[id].boss) return null
  return Math.max(RECALL_PRICING.minimum, Math.round(Object.values(persona.stats).reduce((sum, value) => sum + value, 0) * RECALL_PRICING.perStat / RECALL_PRICING.roundTo) * RECALL_PRICING.roundTo)
}
