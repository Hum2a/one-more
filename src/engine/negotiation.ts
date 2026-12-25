import type { Personality } from '../game/data'
import { MOOD_CHANCE, REACTION_BRANCHES, TALK_PROMPTS, type ShadowMood } from '../game/talk'
import type { BattleState, Combatant, DemandKind } from './types'
import { battleYenFor } from './affinity'

const NEGOTIATION_BASE: Record<Personality, Record<Exclude<DemandKind, 'talk'>, number>> = {
  timid: { money: 0.85, item: 0.7, recruit: 0.55, group: 0.4 },
  gloomy: { money: 0.55, item: 0.75, recruit: 0.65, group: 0.38 },
  upbeat: { money: 0.7, item: 0.85, recruit: 0.75, group: 0.5 },
  irritable: { money: 0.45, item: 0.5, recruit: 0.35, group: 0.22 },
}

export { TALK_PROMPTS, REACTION_BRANCHES, MOOD_CHANCE }

export function moodOf(state: BattleState, target: Combatant): ShadowMood {
  if (state.moods[target.uid]) return state.moods[target.uid]
  if (target.status && ['fear', 'despair'].includes(target.status.kind)) return 'afraid'
  if (target.status && ['rage', 'brainwash'].includes(target.status.kind)) return 'angry'
  if (target.hp / target.maxHp < 0.35) return 'afraid'
  return 'calm'
}

export function negotiationChance(state: BattleState, target: Combatant, demand: DemandKind): number {
  if (target.boss || target.fled || target.hp <= 0) return 0
  if (demand === 'talk') return 1
  const personality = target.personality ?? 'gloomy'
  const woundedBonus = (1 - target.hp / target.maxHp) * 0.15
  const difficulty = state.difficulty === 'story' ? 0.15 : state.difficulty === 'easy' ? 0.1 : state.difficulty === 'merciless' ? -0.15 : state.difficulty === 'hard' ? -0.1 : 0
  const mood = MOOD_CHANCE[moodOf(state, target)]
  const talk = state.talkBonus[target.uid] ?? 0
  const history = state.negotiationHistory[target.defId]
  const exploit = history && history.successes >= 2 ? -0.25 : history && history.attempts >= 3 ? -0.12 : 0
  const ailment = target.status && ['dizzy', 'sleep', 'fear'].includes(target.status.kind) ? 0.08 : 0
  const base = NEGOTIATION_BASE[personality][demand]
  return Math.max(0.08, Math.min(0.95, base + woundedBonus + difficulty + mood + talk + exploit + ailment))
}

export function demandYen(state: BattleState, target: Combatant): number {
  return Math.round(battleYenFor(target, state.difficulty) * 1.6)
}

export function groupYen(state: BattleState): number {
  return Math.round(state.enemies.filter((enemy) => enemy.hp > 0 && !enemy.fled && !enemy.boss).reduce((sum, enemy) => sum + demandYen(state, enemy), 0) * 0.7)
}

export function reactionCopy(target: Combatant, branch: 'money' | 'item' | 'recruit' | 'refuse'): string {
  const personality = target.personality ?? 'gloomy'
  return REACTION_BRANCHES[personality][branch]
}

/** Exposed for the balance sim and tests: raw tables plus the live chance. */
export function negotiationTables() {
  return { base: NEGOTIATION_BASE, mood: MOOD_CHANCE, prompts: TALK_PROMPTS, reactions: REACTION_BRANCHES }
}
