import { SKILLS } from '../game/data'
import { aiFor } from '../game/ai-data'
import { forcedAilmentAction } from './ailments'
import { bossScriptOf } from './boss'
import { pushLog } from './log'
import { rng } from './rng'
import { activeCombatant, living } from './selectors'
import { BASIC_ATTACK, executeSkill, payCost } from './skills'
import { advanceTurn, afterAction } from './turn'
import type { Action, BattleEvent, BattleState, Combatant } from './types'

/** Enemy policy used by auto-battle, the balance sim, and live fights. */
export interface EnemyPolicy {
  choose(state: BattleState, enemy: Combatant): Action
}

export function chooseEnemyAction(state: BattleState, enemy: Combatant): Action {
  const foes = living(state.party)
  const allies = living(state.enemies)
  const usable = enemy.skills.map((id) => SKILLS[id]).filter((s) => s && enemy.sp >= s.spCost && (!s.hpCostPct || enemy.hp > enemy.maxHp * s.hpCostPct / 100))
  const script = bossScriptOf(enemy)
  const telegraph = script?.telegraph
  if (telegraph && enemy.chargingBossAttack) return { type: 'skill', skillId: telegraph.followUpSkillId }
  if (telegraph && state.round % telegraph.roundEvery === 0 && !enemy.chargingBossAttack && rng(state) < telegraph.chance) {
    const charge = usable.find((s) => s.id === telegraph.skillId)
    if (charge) return { type: 'skill', skillId: charge.id, targetUid: enemy.uid }
  }
  const policy = aiFor(enemy.defId)
  const chargeSkill = usable.find((s) => s.kind === 'charge' && enemy.charge !== s.chargeKind)
  if (chargeSkill && state.round > policy.chargeAfterRound && rng(state) < policy.chargeChance) return { type: 'skill', skillId: chargeSkill.id, targetUid: enemy.uid }
  const hurt = allies.filter((a) => a.hp < a.maxHp * policy.healHpRatio).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
  const heal = usable.find((s) => s.kind === 'heal')
  if (hurt && heal && rng(state) < policy.healChance) return { type: 'skill', skillId: heal.id, targetUid: hurt.uid }
  const supportSkill = usable.find((s) => s.kind === 'buff' || s.kind === 'debuff')
  if (supportSkill && state.round <= policy.supportEarlyRounds && rng(state) < policy.supportChance) {
    const target = supportSkill.kind === 'buff' ? enemy : foes[Math.floor(rng(state) * foes.length)]
    return { type: 'skill', skillId: supportSkill.id, targetUid: target.uid }
  }
  const barrierSkill = usable.find((s) => s.kind === 'barrier' && !enemy.barrier)
  if (barrierSkill && state.round <= policy.barrierEarlyRounds && rng(state) < policy.barrierChance) return { type: 'skill', skillId: barrierSkill.id, targetUid: enemy.uid }
  const damageSkills = usable.filter((s) => s.kind === 'damage' || s.kind === 'status' || s.kind === 'instant')
  const weaknessSeek = state.difficultyRules?.aggression ?? policy.weaknessHunt[state.difficulty]
  if (damageSkills.length && rng(state) < weaknessSeek) {
    for (const skill of damageSkills) {
      if (!skill.element) continue
      const victim = foes.find((f) => !f.down && f.affinities[skill.element!] === 'weak')
      if (victim) return { type: 'skill', skillId: skill.id, targetUid: victim.uid }
    }
  }
  if (damageSkills.length && rng(state) < policy.randomSkillChance) {
    const skill = damageSkills[Math.floor(rng(state) * damageSkills.length)]
    const target = skill.target === 'allEnemies' ? undefined : foes[Math.floor(rng(state) * foes.length)]
    return { type: 'skill', skillId: skill.id, targetUid: target?.uid }
  }
  const target = foes[Math.floor(rng(state) * foes.length)]
  return { type: 'attack', targetUid: target.uid }
}

export const dataEnemyPolicy: EnemyPolicy = { choose: chooseEnemyAction }

export function performEnemyTurn(input: BattleState): { state: BattleState; events: BattleEvent[] } {
  const state = structuredClone(input)
  const events: BattleEvent[] = []
  if (state.phase !== 'enemy') return { state, events }
  const actor = activeCombatant(state)
  if (forcedAilmentAction(state, events, actor)) return { state, events }
  const action = chooseEnemyAction(state, actor)
  if (action.type === 'skill') {
    const skill = SKILLS[action.skillId]
    if (skill && payCost(actor, skill)) {
      const script = bossScriptOf(actor)
      if (script?.telegraph && skill.id === script.telegraph.skillId) {
        actor.chargingBossAttack = true
        const kind = actor.defId === 'satanael' ? 'charge' : 'telegraph'
        pushLog(state, events, { kind, text: script.telegraph.text, targetUid: actor.uid })
      }
      if (script?.telegraph && skill.id === script.telegraph.followUpSkillId) actor.chargingBossAttack = false
      const earned = executeSkill(state, events, actor, skill, action.targetUid)
      afterAction(state, events, actor, earned)
      return { state, events }
    }
  }
  if (action.type === 'attack') {
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, action.targetUid)
    afterAction(state, events, actor, earned)
    return { state, events }
  }
  advanceTurn(state, events)
  return { state, events }
}
