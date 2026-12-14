import { afterAction, advanceTurn } from './turn'
import { BASIC_ATTACK, executeSkill } from './skills'
import { formatYen } from './format'
import { pushLog } from './log'
import { randomOf, rng } from './rng'
import { allCombatants, living } from './selectors'
import type { BattleEvent, BattleState, Combatant } from './types'

/** Ailments that hijack the chosen action. Returns true if the turn was consumed. */
export function forcedAilmentAction(state: BattleState, events: BattleEvent[], actor: Combatant): boolean {
  const kind = actor.status?.kind
  if (!kind || !['rage', 'brainwash', 'confuse'].includes(kind)) return false
  const foes = living(actor.side === 'party' ? state.enemies : state.party)
  const everyone = living(allCombatants(state)).filter((c) => c.uid !== actor.uid)
  if (kind === 'rage') {
    if (!foes.length) return false
    const target = randomOf(state, foes)
    pushLog(state, events, { kind: 'status', text: `${actor.name} is enraged and lashes out at ${target.name}!`, targetUid: target.uid, actorUid: actor.uid })
    const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
    afterAction(state, events, actor, earned)
    return true
  }
  if (kind === 'brainwash') {
    if (!everyone.length) return false
    const target = randomOf(state, everyone)
    pushLog(state, events, { kind: 'status', text: `${actor.name} is brainwashed and turns on ${target.name}!`, targetUid: target.uid, actorUid: actor.uid })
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
      pushLog(state, events, { kind: 'status', text: `Confused, ${actor.name} throws away ¥${formatYen(lost)}!`, targetUid: actor.uid, actorUid: actor.uid, amount: lost })
    } else {
      const gained = 300 + Math.floor(rng(state) * 700)
      state.stats.yenEarned += gained
      pushLog(state, events, { kind: 'status', text: `Confused, ${actor.name} throws ¥${formatYen(gained)} at the party!`, targetUid: actor.uid, actorUid: actor.uid, amount: gained })
    }
    advanceTurn(state, events)
    return true
  }
  if (roll < 0.6 || !everyone.length) {
    pushLog(state, events, { kind: 'status', text: `${actor.name} is confused and does nothing.`, targetUid: actor.uid, actorUid: actor.uid })
    advanceTurn(state, events)
    return true
  }
  const target = randomOf(state, everyone)
  pushLog(state, events, { kind: 'status', text: `${actor.name} is confused and attacks ${target.name}!`, targetUid: target.uid, actorUid: actor.uid })
  const earned = executeSkill(state, events, actor, BASIC_ATTACK, target.uid)
  afterAction(state, events, actor, earned)
  return true
}
