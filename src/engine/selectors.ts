import type { BattleState, Combatant } from './types'

export function allCombatants(state: BattleState): Combatant[] { return [...state.party, ...state.enemies] }
export function findCombatant(state: BattleState, uid: string): Combatant | undefined { return allCombatants(state).find((c) => c.uid === uid) }
export function activeCombatant(state: BattleState): Combatant { return findCombatant(state, state.activeUid) ?? state.party[0] }
export function living(list: Combatant[]): Combatant[] { return list.filter((c) => c.hp > 0 && !c.fled) }

export function effectiveAgility(c: Combatant): number {
  return c.stats.ag * (1 + 0.25 * c.buffs.agi.stage)
}
