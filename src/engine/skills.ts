import { AILMENT_LABEL, type BuffStat, type ChargeKind, type Skill } from '../game/data'
import { affinityOf, discover } from './affinity'
import { dealDamage, maybeSatanaelThresholds } from './damage'
import { pushLog } from './log'
import { rng } from './rng'
import { findCombatant, living } from './selectors'
import type { BattleEvent, BattleState, Combatant, DamageOptions } from './types'

export const BASIC_ATTACK: Skill = { id: 'attack', name: 'Attack', kind: 'damage', element: 'phys', power: 48, spCost: 0, accuracy: 95, target: 'enemy', blurb: '' }
export const GUN_ATTACK: Skill = { id: 'gun', name: 'Gun', kind: 'damage', element: 'gun', power: 52, spCost: 0, accuracy: 90, target: 'enemy', blurb: '' }

export function targetsFor(state: BattleState, actor: Combatant, skill: Skill, targetUid?: string): Combatant[] {
  const foes = actor.side === 'party' ? state.enemies : state.party
  const allies = actor.side === 'party' ? state.party : state.enemies
  switch (skill.target) {
    case 'allEnemies': return living(foes)
    case 'allAllies': return living(allies)
    case 'self': return [actor]
    case 'ally': {
      const t = targetUid ? findCombatant(state, targetUid) : undefined
      return t ? [t] : [actor]
    }
    default: {
      const t = targetUid ? findCombatant(state, targetUid) : living(foes)[0]
      return t && t.hp > 0 ? [t] : []
    }
  }
}

export function executeSkill(state: BattleState, events: BattleEvent[], actor: Combatant, skill: Skill, targetUid?: string, opts: DamageOptions = {}): boolean {
  // Returns true if a One More was earned.
  const targets = targetsFor(state, actor, skill, targetUid)
  if (skill.kind === 'damage') {
    const element = skill.element ?? 'phys'
    const chargeKind: ChargeKind = element === 'phys' || element === 'gun' ? 'phys' : 'magic'
    const boosted = actor.charge === chargeKind
    if (boosted) {
      actor.charge = undefined
      pushLog(state, events, { kind: 'charge', text: `${actor.name}'s ${chargeKind === 'phys' ? 'Charge' : 'Concentrate'} unleashes!`, targetUid: actor.uid })
    }
    let earned = false
    for (const target of targets) {
      const [minHits, maxHits] = skill.hits ?? [1, 1]
      const hitCount = minHits + Math.floor(rng(state) * (maxHits - minHits + 1))
      for (let hitIndex = 0; hitIndex < hitCount && target.hp > 0 && !target.fled; hitIndex++) {
        const hit = dealDamage(state, events, actor, target, skill, boosted ? 2.5 : 1, opts)
        if (hit.downed) earned = true
      }
    }
    return earned
  }
  if (skill.kind === 'charge' && skill.chargeKind) {
    actor.charge = skill.chargeKind
    pushLog(state, events, { kind: 'charge', text: `${actor.name} uses ${skill.name} — next ${skill.chargeKind === 'phys' ? 'physical' : 'magic'} attack deals 2.5× damage.`, targetUid: actor.uid })
    return false
  }
  if (skill.kind === 'instant') {
    const element = skill.element ?? 'bless'
    for (const target of targets) {
      if (target.hp <= 0 || target.fled) continue
      discover(state, target, element)
      const affinity = affinityOf(state, target, element)
      if (affinity === 'null' || affinity === 'drain') {
        pushLog(state, events, { kind: 'null', text: `${target.name} is untouched by ${skill.name}.`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
        continue
      }
      let chance = skill.instantChance ?? 0.4
      chance += (actor.stats.lu - target.stats.lu) * 0.004
      if (affinity === 'weak') chance += 0.2
      if (affinity === 'resist') chance -= 0.2
      if (target.boss) chance *= 0.25
      if (target.guarding) chance *= 0.5
      chance = Math.max(0.05, Math.min(0.9, chance))
      if (affinity === 'repel') {
        if (rng(state) < chance) {
          actor.hp = 0
          pushLog(state, events, { kind: 'instant', text: `${target.name} repels ${skill.name} — ${actor.name} is instantly defeated!`, targetUid: actor.uid, actorUid: target.uid, element, skillId: skill.id })
        } else {
          pushLog(state, events, { kind: 'repel', text: `${target.name} repels ${skill.name}, but ${actor.name} shakes it off.`, targetUid: actor.uid, actorUid: target.uid, element, skillId: skill.id })
        }
        continue
      }
      if (rng(state) < chance) {
        target.hp = 0
        target.down = false
        if (actor.side === 'party') state.stats.damageDealt += 0
        pushLog(state, events, { kind: 'instant', text: `${skill.name} instantly defeats ${target.name}!`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
        maybeSatanaelThresholds(state, events)
      } else {
        pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to claim ${target.name}.`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
      }
    }
    return false
  }
  if (skill.kind === 'barrier' && skill.barrierKind) {
    for (const target of targets) {
      target.barrier = skill.barrierKind
      pushLog(state, events, { kind: 'barrier', text: `${actor.name} wraps ${target.name} in ${skill.name}.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    }
    return false
  }
  for (const target of targets) {
    if (skill.id === 'dekaja') {
      for (const key of ['atk', 'def', 'agi'] as BuffStat[]) if (target.buffs[key].stage > 0) target.buffs[key] = { stage: 0, turns: 0 }
      pushLog(state, events, { kind: 'buff', text: `${actor.name}'s Dekaja strips ${target.name}'s boosts.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    } else if (skill.id === 'dekunda') {
      for (const key of ['atk', 'def', 'agi'] as BuffStat[]) if (target.buffs[key].stage < 0) target.buffs[key] = { stage: 0, turns: 0 }
      pushLog(state, events, { kind: 'buff', text: `${actor.name}'s Dekunda clears ${target.name}'s drops.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    } else if (skill.kind === 'heal') {
      const amount = Math.min(target.maxHp - target.hp, Math.round(skill.power * (0.8 + actor.stats.ma / 80)))
      target.hp += amount
      pushLog(state, events, { kind: 'heal', text: `${actor.name} restores ${amount} HP to ${target.name}.`, targetUid: target.uid, amount })
    } else if (skill.kind === 'revive') {
      if (target.hp <= 0) {
        target.hp = Math.round(target.maxHp / 2)
        target.down = false
        pushLog(state, events, { kind: 'heal', text: `${actor.name} revives ${target.name}!`, targetUid: target.uid })
      }
    } else if (skill.kind === 'buff' || skill.kind === 'debuff') {
      const stat = skill.buffStat ?? 'atk'
      const delta = skill.kind === 'buff' ? 1 : -1
      target.buffs[stat] = { stage: Math.max(-1, Math.min(1, target.buffs[stat].stage + delta)), turns: 3 }
      pushLog(state, events, { kind: 'buff', text: `${target.name}'s ${stat === 'atk' ? 'attack' : stat === 'def' ? 'defence' : 'agility'} ${delta > 0 ? 'rises' : 'falls'}!`, targetUid: target.uid })
    } else if (skill.kind === 'status') {
      if (skill.id === 'patra' || skill.id === 'amrita-drop') {
        target.status = undefined
        pushLog(state, events, { kind: 'heal', text: `${actor.name} clears ${target.name}'s ailment.`, targetUid: target.uid })
      } else if (skill.ailment && target.hp > 0 && !target.status && rng(state) * 100 < skill.accuracy + (actor.stats.lu - target.stats.lu) * 0.4) {
        target.status = { kind: skill.ailment, turns: 3 }
        pushLog(state, events, { kind: 'status', text: `${target.name} is afflicted with ${AILMENT_LABEL[skill.ailment]}!`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
      } else {
        pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to take hold on ${target.name}.`, targetUid: target.uid })
      }
    }
  }
  return false
}

export function skillCosts(actor: Combatant, skill: Skill): { hp: number; sp: number } {
  const hp = skill.hpCostPct ? Math.max(1, Math.round(actor.maxHp * skill.hpCostPct / 100 * (actor.passives.includes('arms-master') ? 0.5 : 1))) : 0
  const sp = skill.spCost > 0 ? Math.max(1, Math.round(skill.spCost * (actor.passives.includes('spell-master') ? 0.5 : 1))) : 0
  return { hp, sp }
}

export function payCost(actor: Combatant, skill: Skill): boolean {
  const cost = skillCosts(actor, skill)
  if (cost.hp > 0 && actor.hp <= cost.hp) return false
  if (cost.sp > 0 && actor.sp < cost.sp) return false
  actor.hp -= cost.hp
  actor.sp -= cost.sp
  return true
}
