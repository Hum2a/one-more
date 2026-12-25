import type { Affinity, Element } from '../game/data'
import type { BattleState, Combatant, Difficulty } from './types'

export const BOSS_WEAKNESSES: Element[] = ['fire', 'ice', 'elec', 'wind', 'psy', 'nuke']

export function effectiveAffinity(state: BattleState, target: Combatant, element: Element): Affinity | undefined {
  if (element === 'almighty') return undefined
  if (target.boss && state.bossWeakness === element) return 'weak'
  let affinity = target.affinities[element]
  if (target.passives.includes(`null-${element}`)) return 'null'
  if (target.passives.includes(`resist-${element}`)) {
    if (affinity === 'weak' || affinity === undefined) affinity = 'resist'
  }
  return affinity
}
export function affinityOf(state: BattleState, target: Combatant, element: Element): Affinity | undefined {
  return effectiveAffinity(state, target, element)
}
export function discover(state: BattleState, target: Combatant, element: Element) {
  if (target.side !== 'enemy') return
  target.discovered[element] = effectiveAffinity(state, target, element) ?? 'neutral'
}
export function analyzeTarget(state: BattleState, target: Combatant) {
  for (const element of ['phys', 'gun', 'fire', 'ice', 'elec', 'wind', 'psy', 'nuke', 'bless', 'curse'] as Element[]) discover(state, target, element)
}

export function battleYenFor(enemy: Combatant, difficulty: Difficulty): number {
  const base = enemy.boss ? 6000 : 260 + enemy.tier * 220
  return Math.round(base * (difficulty === 'story' ? 0.7 : difficulty === 'easy' ? 0.85 : difficulty === 'merciless' ? 1.5 : difficulty === 'hard' ? 1.3 : 1))
}
