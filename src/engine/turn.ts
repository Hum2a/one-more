import { AILMENT_LABEL, type BuffStat } from '../game/data'
import { battleYenFor } from './affinity'
import { bossScriptOf, rotatingBoss } from './boss'
import { formatYen } from './format'
import { pushLog } from './log'
import { rng } from './rng'
import { activeCombatant, allCombatants, effectiveAgility, findCombatant, living } from './selectors'
import type { BattleEvent, BattleState, Combatant } from './types'
import { awardBattleXp } from './xp'

export function startRound(state: BattleState, events: BattleEvent[]) {
  state.queue = living(allCombatants(state))
    .sort((a, b) => effectiveAgility(b) - effectiveAgility(a) || a.uid.localeCompare(b.uid))
    .map((c) => c.uid)
  state.queueIndex = 0
  state.actedUids = []
  beginTurn(state, events)
}

export function checkEnd(state: BattleState, events: BattleEvent[]): boolean {
  if (living(state.enemies).length === 0) {
    if (!state.victoryYenAwarded) {
      state.victoryYenAwarded = true
      const defeated = state.enemies.filter((e) => e.hp <= 0 && !e.fled)
      const reward = defeated.reduce((sum, e) => sum + battleYenFor(e, state.difficulty), 0)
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
    // Buffs tick down at round end.
    for (const c of allCombatants(state)) {
      for (const key of ['atk', 'def', 'agi'] as BuffStat[]) {
        if (c.buffs[key].turns > 0) {
          c.buffs[key].turns--
          if (c.buffs[key].turns === 0) c.buffs[key].stage = 0
        }
      }
    }
    const rotator = rotatingBoss(state)
    const rotation = bossScriptOf(rotator)?.weaknessRotation
    if (state.bossWeakness && rotation?.length) {
      const idx = rotation.indexOf(state.bossWeakness)
      state.bossWeakness = rotation[(idx + 1 + rotation.length) % rotation.length]
      pushLog(state, events, { kind: 'info', text: bossScriptOf(rotator)?.weaknessShiftText ?? 'The aura shifts…' })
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
  // Status ticks at the start of the afflicted unit's turn.
  if (unit.status) {
    const { kind } = unit.status
    let skip = false
    if (kind === 'burn') {
      const dmg = Math.max(4, Math.round(unit.maxHp * 0.06))
      unit.hp = Math.max(1, unit.hp - dmg)
      pushLog(state, events, { kind: 'status', text: `${unit.name} is burned for ${dmg}.`, targetUid: unit.uid, amount: dmg })
    } else if (kind === 'despair') {
      const drain = Math.min(unit.sp, Math.max(5, Math.round(unit.maxSp * 0.12)))
      unit.sp -= drain
      pushLog(state, events, { kind: 'status', text: `${unit.name} sinks into despair and loses ${drain} SP.`, targetUid: unit.uid, amount: drain })
      if (unit.status.turns <= 1) {
        unit.hp = 0
        unit.status = undefined
        pushLog(state, events, { kind: 'status', text: `Despair claims ${unit.name}!`, targetUid: unit.uid })
        if (checkEnd(state, events)) return
        state.queueIndex++
        beginTurn(state, events)
        return
      }
    } else if (kind === 'sleep') {
      if (rng(state) < 0.55) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is fast asleep.`, targetUid: unit.uid })
        skip = true
      } else {
        pushLog(state, events, { kind: 'info', text: `${unit.name} wakes up!`, targetUid: unit.uid })
        unit.status = undefined
      }
    } else if (kind === 'fear') {
      const roll = rng(state)
      if (unit.side === 'enemy' && !unit.boss && roll < 0.3) {
        unit.fled = true
        unit.status = undefined
        pushLog(state, events, { kind: 'status', text: `${unit.name} flees in fear!`, targetUid: unit.uid })
        if (checkEnd(state, events)) return
        state.queueIndex++
        beginTurn(state, events)
        return
      }
      if (roll < 0.4) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is too afraid to move!`, targetUid: unit.uid })
        skip = true
      }
    } else if (kind === 'shock' || kind === 'freeze') {
      if (rng(state) < 0.45) {
        pushLog(state, events, { kind: 'status', text: `${unit.name} is ${kind === 'shock' ? 'shocked' : 'frozen'} and can't move!`, targetUid: unit.uid })
        skip = true
      }
    }
    if (unit.status) {
      unit.status.turns--
      if (unit.status.turns <= 0) {
        pushLog(state, events, { kind: 'info', text: `${unit.name} shakes off the ${AILMENT_LABEL[kind].toLowerCase()}.`, targetUid: unit.uid })
        unit.status = undefined
      }
    }
    if (skip) {
      state.queueIndex++
      beginTurn(state, events)
      return
    }
  }
  state.phase = unit.side === 'party' ? 'player' : 'enemy'
}

export function advanceTurn(state: BattleState, events: BattleEvent[]) {
  if (checkEnd(state, events)) return
  const active = activeCombatant(state)
  if (!state.actedUids.includes(active.uid)) state.actedUids.push(active.uid)
  state.pendingOneMore = false
  state.batonRank = 0
  state.queueIndex++
  beginTurn(state, events)
}

export function escapeChance(state: BattleState): number {
  if (living(state.enemies).some((e) => e.boss)) return 0
  const partyAgi = living(state.party).reduce((sum, c) => sum + effectiveAgility(c), 0) / Math.max(1, living(state.party).length)
  const enemyAgi = living(state.enemies).reduce((sum, c) => sum + effectiveAgility(c), 0) / Math.max(1, living(state.enemies).length)
  const diff = state.difficulty === 'easy' ? 0.1 : state.difficulty === 'hard' ? -0.1 : 0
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
  advanceTurn(state, events)
}
