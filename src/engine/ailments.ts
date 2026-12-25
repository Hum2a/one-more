import { AILMENT_RULES, type Ailment } from '../game/data'
import { afterAction, advanceTurn } from './turn'
import { BASIC_ATTACK, executeSkill } from './skills'
import { formatYen } from './format'
import { pushLog } from './log'
import { randomOf, rng } from './rng'
import { allCombatants, living } from './selectors'
import type { BattleEvent, BattleState, Combatant } from './types'

export { tickAilment } from './inflict'

export function ailmentBlocksSkills(unit: Combatant): boolean {
  return !!unit.status && AILMENT_RULES[unit.status.kind].blocksSkills === true
}

/** Ailments that hijack the chosen action. Returns true if the turn was consumed. */
export function forcedAilmentAction(state: BattleState, events: BattleEvent[], actor: Combatant): boolean {
  const kind = actor.status?.kind as Ailment | undefined
  if (!kind) return false
  const force = AILMENT_RULES[kind].forceAction
  if (!force) return false
  const foes = living(actor.side === 'party' ? state.enemies : state.party)
  const everyone = living(allCombatants(state)).filter((c) => c.uid !== actor.uid)
  if (force === 'attack-foe') {
    if (!foes.length) return false
    const target = randomOf(state, foes)
    pushLog(state, events, { kind: 'status', text: `${actor.name} is enraged and lashes out at ${target.name}!`, targetUid: target.uid, actorUid: actor.uid, ailment: kind })
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
    afterAction(state, events, actor, earned)
    return true
  }
  if (force === 'attack-anyone') {
    if (!everyone.length) return false
    const target = randomOf(state, everyone)
    pushLog(state, events, { kind: 'status', text: `${actor.name} is brainwashed and turns on ${target.name}!`, targetUid: target.uid, actorUid: actor.uid, ailment: kind })
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
    afterAction(state, events, actor, earned)
    return true
  }
  // confuse
  const roll = rng(state)
  if (roll < 0.35) {
    if (actor.side === 'party') {
      const lost = Math.min(state.stats.yenEarned, 300 + Math.floor(rng(state) * 700))
      state.stats.yenEarned -= lost
      pushLog(state, events, { kind: 'status', text: `Confused, ${actor.name} throws away ¥${formatYen(lost)}!`, targetUid: actor.uid, actorUid: actor.uid, amount: lost, ailment: 'confuse' })
    } else {
      const gained = 300 + Math.floor(rng(state) * 700)
      state.stats.yenEarned += gained
      pushLog(state, events, { kind: 'status', text: `Confused, ${actor.name} throws ¥${formatYen(gained)} at the party!`, targetUid: actor.uid, actorUid: actor.uid, amount: gained, ailment: 'confuse' })
    }
    advanceTurn(state, events)
    return true
  }
  if (roll < 0.6 || !everyone.length) {
    pushLog(state, events, { kind: 'status', text: `${actor.name} is confused and does nothing.`, targetUid: actor.uid, actorUid: actor.uid, ailment: 'confuse' })
    advanceTurn(state, events)
    return true
  }
  const target = randomOf(state, everyone)
  pushLog(state, events, { kind: 'status', text: `${actor.name} is confused and attacks ${target.name}!`, targetUid: target.uid, actorUid: actor.uid, ailment: 'confuse' })
  const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
  afterAction(state, events, actor, earned)
  return true
}
