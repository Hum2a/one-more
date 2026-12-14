import { SKILLS } from '../game/data'
import { forcedAilmentAction } from './ailments'
import { pushLog } from './log'
import { rng } from './rng'
import { activeCombatant, living } from './selectors'
import { BASIC_ATTACK, executeSkill, payCost } from './skills'
import { advanceTurn, afterAction } from './turn'
import type { Action, BattleEvent, BattleState, Combatant } from './types'

export function chooseEnemyAction(state: BattleState, enemy: Combatant): Action {
  const foes = living(state.party)
  const allies = living(state.enemies)
  const usable = enemy.skills.map((id) => SKILLS[id]).filter((s) => s && enemy.sp >= s.spCost && (!s.hpCostPct || enemy.hp > enemy.maxHp * s.hpCostPct / 100))
  if (enemy.defId === 'satanael' && enemy.chargingBossAttack) return { type: 'skill', skillId: 'megidolaon' }
  if (enemy.defId === 'satanael' && state.round % 3 === 0 && !enemy.chargingBossAttack && rng(state) < 0.75) {
    const concentrate = usable.find((s) => s.id === 'concentrate')
    if (concentrate) return { type: 'skill', skillId: concentrate.id, targetUid: enemy.uid }
  }
  const chargeSkill = usable.find((s) => s.kind === 'charge' && enemy.charge !== s.chargeKind)
  if (chargeSkill && state.round > 1 && rng(state) < 0.22) return { type: 'skill', skillId: chargeSkill.id, targetUid: enemy.uid }
  // Heal a badly hurt ally sometimes.
  const hurt = allies.filter((a) => a.hp < a.maxHp * 0.4).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
  const heal = usable.find((s) => s.kind === 'heal')
  if (hurt && heal && rng(state) < 0.6) return { type: 'skill', skillId: heal.id, targetUid: hurt.uid }
  // Occasional buff/debuff early.
  const supportSkill = usable.find((s) => s.kind === 'buff' || s.kind === 'debuff')
  if (supportSkill && state.round <= 2 && rng(state) < 0.3) {
    const target = supportSkill.kind === 'buff' ? enemy : foes[Math.floor(rng(state) * foes.length)]
    return { type: 'skill', skillId: supportSkill.id, targetUid: target.uid }
  }
  const barrierSkill = usable.find((s) => s.kind === 'barrier' && !enemy.barrier)
  if (barrierSkill && state.round <= 2 && rng(state) < 0.25) return { type: 'skill', skillId: barrierSkill.id, targetUid: enemy.uid }
  const damageSkills = usable.filter((s) => s.kind === 'damage' || s.kind === 'status' || s.kind === 'instant')
  const weaknessSeek = state.difficulty === 'hard' ? 0.8 : state.difficulty === 'normal' ? 0.55 : 0.25
  if (damageSkills.length && rng(state) < weaknessSeek) {
    for (const skill of damageSkills) {
      if (!skill.element) continue
      const victim = foes.find((f) => !f.down && f.affinities[skill.element!] === 'weak')
      if (victim) return { type: 'skill', skillId: skill.id, targetUid: victim.uid }
    }
  }
  if (damageSkills.length && rng(state) < 0.85) {
    const skill = damageSkills[Math.floor(rng(state) * damageSkills.length)]
    const target = skill.target === 'allEnemies' ? undefined : foes[Math.floor(rng(state) * foes.length)]
    return { type: 'skill', skillId: skill.id, targetUid: target?.uid }
  }
  const target = foes[Math.floor(rng(state) * foes.length)]
  return { type: 'attack', targetUid: target.uid }
}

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
      if (actor.defId === 'satanael' && skill.id === 'concentrate') { actor.chargingBossAttack = true; pushLog(state, events, { kind: 'charge', text: 'Satanael is gathering power — guard through the next blast!', targetUid: actor.uid }) }
      if (actor.defId === 'satanael' && skill.id === 'megidolaon') actor.chargingBossAttack = false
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
