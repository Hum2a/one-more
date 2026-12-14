import type { Personality } from '../game/data'
import type { BattleState, Combatant, DemandKind } from './types'
import { battleYenFor } from './affinity'

const NEGOTIATION_BASE: Record<Personality, Record<DemandKind, number>> = {
  timid: { money: 0.85, item: 0.7, recruit: 0.55 },
  gloomy: { money: 0.55, item: 0.75, recruit: 0.65 },
  upbeat: { money: 0.7, item: 0.85, recruit: 0.75 },
  irritable: { money: 0.45, item: 0.5, recruit: 0.35 },
}

export function negotiationChance(state: BattleState, target: Combatant, demand: DemandKind): number {
  if (target.boss || target.fled || target.hp <= 0) return 0
  const personality = target.personality ?? 'gloomy'
  const woundedBonus = (1 - target.hp / target.maxHp) * 0.15
  const difficulty = state.difficulty === 'easy' ? 0.1 : state.difficulty === 'hard' ? -0.1 : 0
  return Math.max(0.15, Math.min(0.95, NEGOTIATION_BASE[personality][demand] + woundedBonus + difficulty))
}

export function demandYen(state: BattleState, target: Combatant): number {
  return Math.round(battleYenFor(target, state.difficulty) * 1.6)
}
