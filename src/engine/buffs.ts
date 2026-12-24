import { BUFF_DURATION, BUFF_STAGE_CAP, type BuffStat } from '../game/data'
import { pushLog } from './log'
import type { BattleEvent, BattleState, Combatant } from './types'

const STAT_LABEL: Record<BuffStat, string> = { atk: 'attack', def: 'defence', agi: 'agility' }
const STATS: BuffStat[] = ['atk', 'def', 'agi']

export function clampBuffStage(stage: number): number {
  return Math.max(-BUFF_STAGE_CAP, Math.min(BUFF_STAGE_CAP, stage))
}

/** Apply a signed stage delta. Reapplying refreshes duration; opposite stages cancel toward 0. Charge/barriers are untouched. */
export function applyBuff(target: Combatant, stat: BuffStat, delta: number, turns = BUFF_DURATION): { stage: number; turns: number } {
  const next = clampBuffStage(target.buffs[stat].stage + delta)
  target.buffs[stat] = next === 0 ? { stage: 0, turns: 0 } : { stage: next, turns }
  return target.buffs[stat]
}

export function cleanseBuffs(target: Combatant, of: 'buffs' | 'debuffs' | 'all'): boolean {
  let changed = false
  for (const stat of STATS) {
    const stage = target.buffs[stat].stage
    const strip = of === 'all' || (of === 'buffs' && stage > 0) || (of === 'debuffs' && stage < 0)
    if (strip && stage !== 0) {
      target.buffs[stat] = { stage: 0, turns: 0 }
      changed = true
    }
  }
  return changed
}

export function tickBuffs(state: BattleState): void {
  for (const combatant of [...state.party, ...state.enemies]) {
    for (const stat of STATS) {
      if (combatant.buffs[stat].turns > 0) {
        combatant.buffs[stat].turns--
        if (combatant.buffs[stat].turns === 0) combatant.buffs[stat].stage = 0
      }
    }
  }
}

export function logBuff(state: BattleState, events: BattleEvent[], target: Combatant, stat: BuffStat, delta: number): void {
  const arrow = delta > 0 ? 'rises' : 'falls'
  pushLog(state, events, {
    kind: 'buff',
    text: `${target.name}'s ${STAT_LABEL[stat]} ${arrow}!`,
    targetUid: target.uid,
    stat,
    stage: target.buffs[stat].stage,
    turns: target.buffs[stat].turns,
  })
}
