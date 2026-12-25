import type { BattleState } from './types'

export const CHALLENGE_MODIFIERS = [
  { id: 'no-items', label: 'No items', detail: 'Consumables and reloads are disabled.', reward: 1.25 },
  { id: 'no-guard', label: 'No guard', detail: 'Guard is disabled.', reward: 1.15 },
  { id: 'desperation', label: 'Desperation', detail: 'Enemies below half HP receive one extra action per round.', reward: 1.25 },
] as const
export type ChallengeModifier = typeof CHALLENGE_MODIFIERS[number]['id']
export interface DifficultyRules {
  enemyScale?: number
  aggression?: number
  healingLimit?: number
  escape?: 'normal' | 'disabled'
  modifiers: ChallengeModifier[]
}
export function normalizeDifficultyRules(value: unknown): DifficultyRules | undefined {
  if (!value || typeof value !== 'object') return undefined
  const raw = value as Partial<DifficultyRules>
  const number = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined
  const enemyScale = number(raw.enemyScale, 0.5, 2)
  const aggression = number(raw.aggression, 0, 1)
  const healingLimit = number(raw.healingLimit, 0, 10)
  const modifiers = CHALLENGE_MODIFIERS.filter(m => Array.isArray(raw.modifiers) && raw.modifiers.includes(m.id)).map(m => m.id)
  return {
    ...(enemyScale !== undefined ? { enemyScale } : {}),
    ...(aggression !== undefined ? { aggression } : {}),
    ...(healingLimit !== undefined ? { healingLimit: Math.floor(healingLimit) } : {}),
    ...(raw.escape === 'disabled' ? { escape: 'disabled' as const } : {}),
    modifiers,
  }
}
export function rewardMultiplier(rules?: DifficultyRules): number {
  return CHALLENGE_MODIFIERS.reduce((n, m) => rules?.modifiers.includes(m.id) ? n * m.reward : n, 1)
}
export function canUseItem(state: BattleState, healing = false): boolean {
  return !state.difficultyRules?.modifiers.includes('no-items') &&
    (!healing || state.difficultyRules?.healingLimit === undefined || (state.healingItemsUsed ?? 0) < state.difficultyRules.healingLimit)
}
export function canGuard(state: BattleState): boolean { return !state.difficultyRules?.modifiers.includes('no-guard') }
