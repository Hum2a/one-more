import { PERSONA_STOCK_LIMIT } from '../game/compendium-data'
import { PARTY_BY_ID } from '../game/data'
import { BOND_PERKS, BOND_TEXT, BOND_THRESHOLDS, BOND_XP } from '../game/bond-data'

export type BondState = Record<string, number> // XP, never redundant stored rank.
export type BondAward = keyof typeof BOND_XP
export type BondRankEvent = { thiefId: string; rank: number; text: string }
const MAX_BOND_XP = BOND_THRESHOLDS[BOND_THRESHOLDS.length - 1]

export function normalizeBonds(value: unknown): BondState {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).flatMap(([id, xp]) => Object.hasOwn(PARTY_BY_ID, id) && typeof xp === 'number' && Number.isFinite(xp) && xp >= 0 ? [[id, Math.min(MAX_BOND_XP, Math.floor(xp))]] : []))
}

export function bondRank(xp: number): number {
  const valid = Number.isFinite(xp) ? Math.max(0, xp) : 0
  return BOND_THRESHOLDS.reduce<number>((rank, threshold, index) => valid >= threshold ? index : rank, 0)
}

export function bondRanks(state: BondState): Record<string, number> {
  return Object.fromEntries(Object.entries(normalizeBonds(state)).map(([id, xp]) => [id, bondRank(xp)]))
}

export function awardBond(state: BondState, thiefIds: readonly string[], reason: BondAward): { bonds: BondState; events: BondRankEvent[] } {
  const bonds = normalizeBonds(state)
  const events: BondRankEvent[] = []
  const amount = BOND_XP[reason]
  if (!amount) return { bonds, events }
  for (const id of new Set(thiefIds)) {
    if (!Object.hasOwn(PARTY_BY_ID, id)) continue
    const before = bondRank(bonds[id] ?? 0)
    bonds[id] = Math.min(MAX_BOND_XP, (bonds[id] ?? 0) + amount)
    for (let rank = before + 1; rank <= bondRank(bonds[id]); rank++) events.push({ thiefId: id, rank, text: BOND_TEXT[rank - 1] })
  }
  return { bonds, events }
}

export function perkValues(rank: number) {
  const available = BOND_PERKS.filter((perk) => perk.rank <= Math.min(10, Math.max(0, rank)))
  const value = (id: string) => available.find((perk) => perk.id === id)?.value ?? 0
  return { batonMultiplier: 1 + value('baton'), followUpChance: value('follow-up'), guardMultiplier: 1 - value('guard'), openingSp: value('sp'), extraWildcardSlots: value('wild-card'), labels: available.map((perk) => perk.label) }
}

/** Rule helpers are pure; caller supplies deterministic engine roll. */
export function bondFollowUp(rank: number, roll: number): boolean {
  return Number.isFinite(roll) && roll >= 0 && roll < perkValues(rank).followUpChance
}

export function validateBonds(): string[] {
  const errors: string[] = []
  if (BOND_THRESHOLDS[0] !== 0 || BOND_THRESHOLDS.length !== 11 || !BOND_THRESHOLDS.every((xp, i) => Number.isInteger(xp) && xp >= 0 && (!i || xp > BOND_THRESHOLDS[i - 1]))) errors.push('invalid rank thresholds')
  if (BOND_TEXT.length !== BOND_THRESHOLDS.length - 1) errors.push('missing rank text cards')
  if (new Set(BOND_PERKS.map((perk) => perk.id)).size !== BOND_PERKS.length || BOND_PERKS.some((perk) => !Number.isFinite(perk.value) || perk.value <= 0 || perk.rank < 1 || perk.rank > 10)) errors.push('invalid perks')
  if (Object.values(BOND_XP).some((xp) => !Number.isInteger(xp) || xp <= 0)) errors.push('invalid campaign progression')
  return errors
}

export function normalizeBondRanks(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {}
  return Object.fromEntries(Object.entries(value).flatMap(([id, rank]) => Object.hasOwn(PARTY_BY_ID, id) && typeof rank === 'number' && Number.isFinite(rank) && rank >= 1 ? [[id, Math.min(10, Math.floor(rank))]] : []))
}
export function wildcardSlots(rank: number): number { return PERSONA_STOCK_LIMIT + perkValues(rank).extraWildcardSlots }
