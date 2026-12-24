import type { Combatant } from './types'
import type { BattleState } from './types'

export const BATON_RANK_CAP = 3
/** Damage bonus per rank: 0 / 25% / 50% / 75%. */
export const BATON_DAMAGE = [0, 0.25, 0.5, 0.75]
/** Healing bonus per rank: 0 / 15% / 30% / 45%. */
export const BATON_HEAL = [0, 0.15, 0.3, 0.45]
/** SP cost discount per rank: 0 / 20% / 40% / 60%. */
export const BATON_SP_DISCOUNT = [0, 0.2, 0.4, 0.6]
/** SP restored to the recipient: 10 × rank. */
export function batonSpRestore(rank: number): number {
  return 10 * rank
}

export function batonDamageMultiplier(rank: number): number {
  return 1 + (BATON_DAMAGE[Math.max(0, Math.min(BATON_RANK_CAP, rank))] ?? 0)
}

export function batonHealMultiplier(rank: number): number {
  return 1 + (BATON_HEAL[Math.max(0, Math.min(BATON_RANK_CAP, rank))] ?? 0)
}

export function batonSpMultiplier(rank: number): number {
  return 1 - (BATON_SP_DISCOUNT[Math.max(0, Math.min(BATON_RANK_CAP, rank))] ?? 0)
}

const BLOCKING_AILMENTS = new Set(['sleep', 'shock', 'freeze', 'fear', 'rage', 'brainwash', 'confuse', 'despair'])

/** Living standing ally who has not acted this chain and is not locked by a hijack/skip ailment. */
export function canReceiveBaton(state: BattleState, actor: Combatant, target: Combatant | undefined): boolean {
  if (!target) return false
  if (target.side !== 'party' || target.uid === actor.uid) return false
  if (target.hp <= 0 || target.fled || target.down) return false
  if (state.actedUids.includes(target.uid)) return false
  if (target.status && BLOCKING_AILMENTS.has(target.status.kind)) return false
  return true
}

/** All-Out damage scale: 1 participant ≈ 1.0× the old 1.4 finisher, 4 participants keep 1.4×. */
export function allOutScale(participantCount: number): number {
  const n = Math.max(1, participantCount)
  return 0.85 + 0.1375 * n
}
