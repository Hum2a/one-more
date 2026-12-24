import { AILMENT_LABEL, AILMENT_RULES, type Ailment, type Skill } from '../game/data'
import { pushLog } from './log'
import { rng } from './rng'
import type { BattleEvent, BattleState, Combatant } from './types'

export function ailmentImmune(target: Combatant, ailment: Ailment): boolean {
  const rule = AILMENT_RULES[ailment]
  if (target.passives.includes('null-ailment')) return true
  if (rule.nullPassive && target.passives.includes(rule.nullPassive)) return true
  return false
}

export function ailmentResistChance(target: Combatant, ailment: Ailment): number {
  const rule = AILMENT_RULES[ailment]
  if (rule.resistPassive && target.passives.includes(rule.resistPassive)) return 0.5
  return 1
}

export type InflictResult = 'landed' | 'immune' | 'blocked' | 'miss'

/** One ailment at a time: already afflicted units ignore a new one. */
export function tryInflictAilment(
  state: BattleState,
  events: BattleEvent[],
  actor: Combatant,
  target: Combatant,
  ailment: Ailment,
  chance: number,
  skill?: Skill,
  opts: { silentFail?: boolean } = {},
): InflictResult {
  if (target.hp <= 0 || target.fled) return 'blocked'
  if (target.status) return 'blocked'
  if (ailmentImmune(target, ailment)) {
    if (!opts.silentFail) {
      pushLog(state, events, {
        kind: 'null',
        text: `${target.name} is immune to ${AILMENT_LABEL[ailment]}.`,
        targetUid: target.uid,
        actorUid: actor.uid,
        skillId: skill?.id,
      })
    }
    return 'immune'
  }
  const roll = chance * ailmentResistChance(target, ailment)
  if (rng(state) >= roll) return 'miss'
  const turns = AILMENT_RULES[ailment].duration
  target.status = { kind: ailment, turns }
  pushLog(state, events, {
    kind: 'status',
    text: `${target.name} is afflicted with ${AILMENT_LABEL[ailment]}!`,
    targetUid: target.uid,
    actorUid: actor.uid,
    skillId: skill?.id,
    ailment,
    turns,
  })
  return 'landed'
}

export function cureAilment(target: Combatant, via: 'patra' | 'amrita'): boolean {
  if (!target.status) return false
  if (via === 'patra' && !AILMENT_RULES[target.status.kind].patraCures) return false
  target.status = undefined
  return true
}

/** Start-of-turn ailment tick. Returns 'skip' if the unit loses the turn, 'dead' if they left the queue. */
export function tickAilment(state: BattleState, events: BattleEvent[], unit: Combatant): 'skip' | 'continue' | 'dead' {
  if (!unit.status) return 'continue'
  const kind = unit.status.kind
  const rule = AILMENT_RULES[kind]
  let skip = false

  if (rule.tick === 'burn') {
    const dmg = Math.max(4, Math.round(unit.maxHp * 0.06))
    unit.hp = Math.max(1, unit.hp - dmg)
    pushLog(state, events, { kind: 'status', text: `${unit.name} is burned for ${dmg}.`, targetUid: unit.uid, amount: dmg, ailment: 'burn' })
  } else if (rule.tick === 'despair') {
    const drain = Math.min(unit.sp, Math.max(5, Math.round(unit.maxSp * 0.12)))
    unit.sp -= drain
    pushLog(state, events, { kind: 'status', text: `${unit.name} sinks into despair and loses ${drain} SP.`, targetUid: unit.uid, amount: drain, ailment: 'despair' })
    if (unit.status.turns <= 1) {
      unit.hp = 0
      unit.status = undefined
      pushLog(state, events, { kind: 'status', text: `Despair claims ${unit.name}!`, targetUid: unit.uid, ailment: 'despair' })
      return 'dead'
    }
  } else if (kind === 'sleep') {
    if (rng(state) < (rule.skipChance ?? 0.55)) {
      pushLog(state, events, { kind: 'status', text: `${unit.name} is fast asleep.`, targetUid: unit.uid, ailment: 'sleep' })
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
      pushLog(state, events, { kind: 'status', text: `${unit.name} flees in fear!`, targetUid: unit.uid, ailment: 'fear' })
      return 'dead'
    }
    if (roll < (rule.skipChance ?? 0.4)) {
      pushLog(state, events, { kind: 'status', text: `${unit.name} is too afraid to move!`, targetUid: unit.uid, ailment: 'fear' })
      skip = true
    }
  } else if (kind === 'shock' || kind === 'freeze') {
    if (rng(state) < (rule.skipChance ?? 0.45)) {
      pushLog(state, events, { kind: 'status', text: `${unit.name} is ${kind === 'shock' ? 'shocked' : 'frozen'} and can't move!`, targetUid: unit.uid, ailment: kind })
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
  return skip ? 'skip' : 'continue'
}
