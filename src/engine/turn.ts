import { BOSS_WEAKNESSES, battleYenFor } from './affinity'
import { bossScriptOf, rotatingBoss } from './boss'
import { tickBuffs } from './buffs'
import { formatYen } from './format'
import { tickAilment } from './inflict'
import { pushLog } from './log'
import { activeCombatant, allCombatants, effectiveAgility, findCombatant, living } from './selectors'
import type { BattleEvent, BattleState, Combatant } from './types'
import { rewardMultiplier } from './difficulty'
import { awardBattleXp } from './xp'

export function startRound(state: BattleState, events: BattleEvent[]) {
  state.queue = living(allCombatants(state))
    .sort((a, b) => effectiveAgility(b) - effectiveAgility(a) || a.uid.localeCompare(b.uid))
    .map((c) => c.uid)
  state.queueIndex = 0
  state.actedUids = []
  if (state.difficultyRules?.modifiers.includes('desperation')) state.desperationUids = []
  beginTurn(state, events)
}

export function checkEnd(state: BattleState, events: BattleEvent[]): boolean {
  if (living(state.enemies).length === 0) {
    if (!state.victoryYenAwarded) {
      state.victoryYenAwarded = true
      const defeated = state.enemies.filter((e) => e.hp <= 0 && !e.fled)
      const reward = Math.round(defeated.reduce((sum, e) => sum + battleYenFor(e, state.difficulty), 0) * rewardMultiplier(state.difficultyRules))
      if (reward > 0) {
        state.stats.yenEarned += reward
        pushLog(state, events, { kind: 'negotiate', text: `The shadows leave behind ¥${formatYen(reward)}.`, amount: reward })
      }
    }
    state.phase = 'won'
    pushLog(state, events, { kind: 'win', text: 'The shadows dissolve. Victory!' })
    awardBattleXp(state, events)
    return true
  }
  if (living(state.party).length === 0) {
    state.phase = 'lost'
    pushLog(state, events, { kind: 'lose', text: 'The party has fallen…' })
    return true
  }
  return false
}

export function beginTurn(state: BattleState, events: BattleEvent[]) {
  if (checkEnd(state, events)) return
  while (state.queueIndex < state.queue.length) {
    const unit = findCombatant(state, state.queue[state.queueIndex])
    if (unit && unit.hp > 0 && !unit.fled) break
    state.queueIndex++
  }
  if (state.queueIndex >= state.queue.length) {
    state.round++
    tickBuffs(state)
    const rotator = rotatingBoss(state)
    const rotation = bossScriptOf(rotator)?.weaknessRotation ?? BOSS_WEAKNESSES
    if (state.bossWeakness && rotation.length) {
      const idx = rotation.indexOf(state.bossWeakness)
      state.bossWeakness = rotation[(idx + 1 + rotation.length) % rotation.length]
      pushLog(state, events, { kind: 'info', text: bossScriptOf(rotator)?.weaknessShiftText ?? 'Satan’s aura shifts…' })
    }
    startRound(state, events)
    return
  }
  const unit = findCombatant(state, state.queue[state.queueIndex])!
  state.activeUid = unit.uid
  state.pendingOneMore = false
  state.batonRank = 0
  unit.guarding = false
  if (unit.down) {
    unit.down = false
    pushLog(state, events, { kind: 'info', text: `${unit.name} gets back up.`, targetUid: unit.uid })
  }
  state.switchedUid = undefined
  state.batonChain = []
  // Passive regeneration at the start of the owner's turn.
  if (unit.passives.includes('regenerate-1') && unit.hp < unit.maxHp) {
    const amount = Math.min(unit.maxHp - unit.hp, Math.round(unit.maxHp * 0.04))
    unit.hp += amount
    pushLog(state, events, { kind: 'heal', text: `${unit.name}'s Regenerate restores ${amount} HP.`, targetUid: unit.uid, amount })
  }
  if (unit.passives.includes('invigorate-1') && unit.sp < unit.maxSp) {
    const amount = Math.min(unit.maxSp - unit.sp, 5)
    unit.sp += amount
    pushLog(state, events, { kind: 'heal', text: `${unit.name}'s Invigorate restores ${amount} SP.`, targetUid: unit.uid, amount })
  }
  const tick = tickAilment(state, events, unit)
  if (tick === 'dead') {
    if (checkEnd(state, events)) return
    state.queueIndex++
    beginTurn(state, events)
    return
  }
  if (tick === 'skip') {
    state.queueIndex++
    beginTurn(state, events)
    return
  }
  state.phase = unit.side === 'party' ? 'player' : 'enemy'
}

export function advanceTurn(state: BattleState, events: BattleEvent[]) {
  if (checkEnd(state, events)) return
  const active = activeCombatant(state)
  if (!state.actedUids.includes(active.uid)) state.actedUids.push(active.uid)
  state.pendingOneMore = false
  state.batonRank = 0
  state.batonChain = []
  state.queueIndex++
  beginTurn(state, events)
}

export function escapeChance(state: BattleState): number {
  if (state.difficultyRules?.escape === 'disabled' || living(state.enemies).some((e) => e.boss)) return 0
  const partyAgi = living(state.party).reduce((sum, c) => sum + effectiveAgility(c), 0) / Math.max(1, living(state.party).length)
  const enemyAgi = living(state.enemies).reduce((sum, c) => sum + effectiveAgility(c), 0) / Math.max(1, living(state.enemies).length)
  const diff = state.difficulty === 'story' ? 0.15 : state.difficulty === 'easy' ? 0.1 : state.difficulty === 'merciless' ? -0.15 : state.difficulty === 'hard' ? -0.1 : 0
  return Math.max(0.25, Math.min(0.9, 0.55 + (partyAgi - enemyAgi) * 0.01 + diff))
}

export function afterAction(state: BattleState, events: BattleEvent[], actor: Combatant, earnedOneMore: boolean) {
  if (checkEnd(state, events)) return
  if (actor.side === 'party' && living(state.enemies).every((e) => e.down)) {
    state.phase = 'holdup'
    pushLog(state, events, { kind: 'holdup', text: 'Hold Up! Every shadow is down.' })
    return
  }
  if (earnedOneMore) {
    state.pendingOneMore = true
    state.phase = actor.side === 'party' ? 'player' : 'enemy'
    if (actor.side === 'party') state.stats.oneMores++
    pushLog(state, events, { kind: 'one-more', text: `${actor.name} gets One More!`, targetUid: actor.uid })
    return
  }
  if (actor.side === 'enemy' && actor.hp > 0 && actor.hp <= actor.maxHp / 2 &&
      state.difficultyRules?.modifiers.includes('desperation') && !state.desperationUids?.includes(actor.uid)) {
    (state.desperationUids ??= []).push(actor.uid)
    state.phase = 'enemy'
    pushLog(state, events, { kind: 'info', text: actor.name + ' takes a desperation action.', actorUid: actor.uid })
    return
  }
  advanceTurn(state, events)
}
