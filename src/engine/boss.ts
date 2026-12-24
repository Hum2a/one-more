import { SHADOW_BY_ID, UNIT_BY_ID } from '../game/data'
import { BOSS_SCRIPTS, type BossScript } from '../game/ai-data'
import { makeCombatant } from './combatants'
import { pushLog } from './log'
import type { BattleEvent, BattleState, Combatant } from './types'

export function bossScriptOf(unit: Combatant | undefined): BossScript | undefined {
  if (!unit) return undefined
  return BOSS_SCRIPTS[unit.defId]
}

export function rotatingBoss(state: BattleState): Combatant | undefined {
  return state.enemies.find((enemy) => enemy.hp > 0 && bossScriptOf(enemy)?.weaknessRotation?.length)
}

export function applyBossThresholds(state: BattleState, events: BattleEvent[]) {
  for (const boss of state.enemies) {
    if (boss.hp <= 0) continue
    const script = BOSS_SCRIPTS[boss.defId]
    if (!script) continue
    const ratio = boss.hp / boss.maxHp
    const summons = script.summons
    while ((boss.summonedAdds ?? 0) < summons.length && ratio <= summons[boss.summonedAdds ?? 0].hpRatio) {
      const addId = summons[boss.summonedAdds ?? 0].unitId
      const def = UNIT_BY_ID[addId] ?? SHADOW_BY_ID[addId]
      if (!def) break
      const add = makeCombatant(def, 'enemy', state.enemies.length, state.difficulty)
      state.enemies.push(add)
      state.queue.splice(state.queueIndex + 1, 0, add.uid)
      boss.summonedAdds = (boss.summonedAdds ?? 0) + 1
      const template = script.summonText ?? '{name} takes the field!'
      pushLog(state, events, { kind: 'summon', text: template.replace('{name}', add.name), targetUid: add.uid })
    }
    if (script.enrageHpRatio != null && ratio <= script.enrageHpRatio && !boss.enraged) {
      boss.enraged = true
      boss.buffs.atk = { stage: 1, turns: 99 }
      pushLog(state, events, { kind: 'buff', text: script.enrageText ?? `${boss.name} enrages!`, targetUid: boss.uid })
    }
  }
}
