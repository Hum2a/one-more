import {
  AILMENT_LABEL,
  AILMENT_RULES,
  BUFF_DURATION,
  type Ailment,
  type ChargeKind,
  type EffectCondition,
  type Skill,
  type SkillEffect,
} from '../game/data'
import { affinityOf, discover } from './affinity'
import { applyBuff, cleanseBuffs, logBuff } from './buffs'
import { batonHealMultiplier, batonSpMultiplier } from './baton'
import { dealDamage, maybeSatanaelThresholds } from './damage'
import { tryInflictAilment } from './inflict'
import { pushLog } from './log'
import { rng } from './rng'
import { findCombatant, living } from './selectors'
import type { BattleEvent, BattleState, Combatant, DamageOptions } from './types'

export const BASIC_ATTACK: Skill = { id: 'attack', name: 'Attack', kind: 'damage', element: 'phys', power: 48, spCost: 0, accuracy: 95, target: 'enemy', blurb: '' }
export const GUN_ATTACK: Skill = { id: 'gun', name: 'Gun', kind: 'damage', element: 'gun', power: 52, spCost: 0, accuracy: 90, target: 'enemy', blurb: '' }

interface EffectCtx {
  actor: Combatant
  skill: Skill
  opts: DamageOptions
  earned: boolean
  lastDamage: number
}

export function compileEffects(skill: Skill): SkillEffect[] {
  if (skill.effects && skill.effects.length > 0) return skill.effects
  switch (skill.kind) {
    case 'damage':
      return [{
        type: 'damage',
        element: skill.element,
        power: skill.power,
        hits: skill.hits,
        critBonus: skill.critBonus,
        ailment: skill.ailment,
        ailmentChance: skill.ailmentChance,
      }]
    case 'heal':
      return [{ type: 'heal', power: skill.power }]
    case 'revive':
      return [{ type: 'revive', ratio: 0.5 }]
    case 'buff':
      if (skill.id === 'dekunda') return [{ type: 'cleanse', of: 'debuffs' }]
      return [{ type: 'buff', stat: skill.buffStat ?? 'atk', delta: 1, turns: BUFF_DURATION }]
    case 'debuff':
      if (skill.id === 'dekaja') return [{ type: 'cleanse', of: 'buffs' }]
      return [{ type: 'buff', stat: skill.buffStat ?? 'atk', delta: -1, turns: BUFF_DURATION }]
    case 'status':
      if (skill.id === 'patra' || skill.id === 'amrita-drop' || skill.id === 'me-patra') {
        return [{ type: 'cureAilment' }]
      }
      if (skill.ailment) return [{ type: 'ailment', ailment: skill.ailment }]
      return []
    case 'charge':
      return [{ type: 'charge', chargeKind: skill.chargeKind ?? 'phys' }]
    case 'barrier':
      return [{ type: 'barrier', barrierKind: skill.barrierKind ?? 'phys' }]
    case 'instant':
      return [{ type: 'instant', element: skill.element, chance: skill.instantChance }]
    default:
      return []
  }
}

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

function hasDamageEffect(effects: SkillEffect[]): boolean {
  return effects.some((effect) => {
    if (effect.type === 'damage') return true
    if (effect.type === 'if') return hasDamageEffect(effect.do) || hasDamageEffect(effect.else ?? [])
    return false
  })
}

function consumeCharge(state: BattleState, events: BattleEvent[], actor: Combatant, skill: Skill): number {
  const damage = compileEffects(skill).find((effect) => effect.type === 'damage')
  const element = (damage && damage.type === 'damage' ? damage.element : skill.element) ?? 'phys'
  const chargeKind: ChargeKind = element === 'phys' || element === 'gun' ? 'phys' : 'magic'
  if (actor.charge !== chargeKind) return 1
  actor.charge = undefined
  pushLog(state, events, { kind: 'charge', text: `${actor.name}'s ${chargeKind === 'phys' ? 'Charge' : 'Concentrate'} unleashes!`, targetUid: actor.uid })
  return 2.5
}

function conditionHolds(state: BattleState, target: Combatant, skill: Skill, cond: EffectCondition): boolean {
  if (cond.if === 'hpBelow') return target.hp / target.maxHp <= cond.ratio
  if (cond.if === 'ailment') {
    if (!target.status) return false
    return cond.ailment ? target.status.kind === cond.ailment : true
  }
  const element = cond.element ?? skill.element ?? 'phys'
  return affinityOf(state, target, element) === 'weak'
}

function resolveList(state: BattleState, events: BattleEvent[], ctx: EffectCtx, target: Combatant, effects: SkillEffect[], chargeMul: number): void {
  for (const effect of effects) resolveOne(state, events, ctx, target, effect, chargeMul)
}

function resolveOne(state: BattleState, events: BattleEvent[], ctx: EffectCtx, target: Combatant, effect: SkillEffect, chargeMul: number): void {
  const { actor, skill, opts } = ctx
  if (effect.type === 'if') {
    const ok = conditionHolds(state, target, skill, effect.when)
    resolveList(state, events, ctx, target, ok ? effect.do : (effect.else ?? []), chargeMul)
    return
  }
  if (effect.type === 'damage') {
    const hitSkill: Skill = {
      ...skill,
      kind: 'damage',
      element: effect.element ?? skill.element,
      power: effect.power ?? skill.power,
      hits: effect.hits ?? skill.hits,
      critBonus: effect.critBonus ?? skill.critBonus,
      ailment: effect.ailment ?? skill.ailment,
      ailmentChance: effect.ailmentChance ?? skill.ailmentChance,
    }
    const [minHits, maxHits] = hitSkill.hits ?? [1, 1]
    const hitCount = minHits + Math.floor(rng(state) * (maxHits - minHits + 1))
    for (let hitIndex = 0; hitIndex < hitCount && target.hp > 0 && !target.fled; hitIndex++) {
      const hit = dealDamage(state, events, actor, target, hitSkill, chargeMul, opts)
      ctx.lastDamage += hit.amount
      if (hit.downed) ctx.earned = true
    }
    return
  }
  if (effect.type === 'heal') {
    if (target.hp <= 0) return
    let amount: number
    if (effect.fromDamage != null) {
      amount = Math.min(actor.maxHp - actor.hp, Math.round(ctx.lastDamage * effect.fromDamage))
      actor.hp += amount
      pushLog(state, events, { kind: 'heal', text: `${actor.name} drains ${amount} HP from ${target.name}.`, targetUid: actor.uid, amount, actorUid: actor.uid, skillId: skill.id })
      return
    }
    const power = effect.power ?? skill.power
    amount = Math.min(target.maxHp - target.hp, Math.round(power * (0.8 + actor.stats.ma / 80) * (actor.side === 'party' ? batonHealMultiplier(state.batonRank) : 1)))
    target.hp += amount
    pushLog(state, events, { kind: 'heal', text: `${actor.name} restores ${amount} HP to ${target.name}.`, targetUid: target.uid, amount })
    return
  }
  if (effect.type === 'revive') {
    if (target.hp <= 0) {
      target.hp = Math.round(target.maxHp * (effect.ratio ?? 0.5))
      target.down = false
      pushLog(state, events, { kind: 'heal', text: `${actor.name} revives ${target.name}!`, targetUid: target.uid })
    }
    return
  }
  if (effect.type === 'ailment') {
    const chance = effect.chance ?? (skill.accuracy + (actor.stats.lu - target.stats.lu) * 0.4) / 100
    if (target.hp <= 0) return
    const result = tryInflictAilment(state, events, actor, target, effect.ailment, chance, skill)
    if (result === 'miss' || result === 'blocked') {
      pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to take hold on ${target.name}.`, targetUid: target.uid })
    }
    return
  }
  if (effect.type === 'cureAilment') {
    if (!target.status) {
      pushLog(state, events, { kind: 'heal', text: `${actor.name} clears ${target.name}'s ailment.`, targetUid: target.uid })
      return
    }
    const allowed = effect.ailments ?? (
      skill.id === 'amrita-drop' || skill.id === 'amrita-soda'
        ? (Object.keys(AILMENT_RULES) as Ailment[])
        : (Object.keys(AILMENT_RULES) as Ailment[]).filter((kind) => AILMENT_RULES[kind].patraCures)
    )
    if (allowed.includes(target.status.kind)) {
      target.status = undefined
      pushLog(state, events, { kind: 'heal', text: `${actor.name} clears ${target.name}'s ailment.`, targetUid: target.uid })
    } else {
      pushLog(state, events, { kind: 'miss', text: `${skill.name} cannot clear ${AILMENT_LABEL[target.status.kind]} from ${target.name}.`, targetUid: target.uid })
    }
    return
  }
  if (effect.type === 'buff') {
    applyBuff(target, effect.stat, effect.delta, effect.turns ?? BUFF_DURATION)
    logBuff(state, events, target, effect.stat, effect.delta)
    return
  }
  if (effect.type === 'cleanse') {
    cleanseBuffs(target, effect.of)
    const text = effect.of === 'buffs'
      ? `${actor.name}'s Dekaja strips ${target.name}'s boosts.`
      : effect.of === 'debuffs'
        ? `${actor.name}'s Dekunda clears ${target.name}'s drops.`
        : `${actor.name} clears ${target.name}'s stat changes.`
    pushLog(state, events, { kind: 'buff', text, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    return
  }
  if (effect.type === 'sp') {
    if (effect.amount >= 0) {
      const gained = Math.min(target.maxSp - target.sp, effect.amount)
      target.sp += gained
      pushLog(state, events, { kind: 'heal', text: `${actor.name} restores ${gained} SP to ${target.name}.`, targetUid: target.uid, amount: gained })
    } else {
      const lost = Math.min(target.sp, -effect.amount)
      target.sp -= lost
      pushLog(state, events, { kind: 'status', text: `${actor.name} drains ${lost} SP from ${target.name}.`, targetUid: target.uid, amount: lost, actorUid: actor.uid, skillId: skill.id })
    }
    return
  }
  if (effect.type === 'charge') {
    actor.charge = effect.chargeKind
    pushLog(state, events, { kind: 'charge', text: `${actor.name} uses ${skill.name} — next ${effect.chargeKind === 'phys' ? 'physical' : 'magic'} attack deals 2.5× damage.`, targetUid: actor.uid })
    return
  }
  if (effect.type === 'barrier') {
    target.barrier = effect.barrierKind
    pushLog(state, events, { kind: 'barrier', text: `${actor.name} wraps ${target.name} in ${skill.name}.`, targetUid: target.uid, actorUid: actor.uid, skillId: skill.id })
    return
  }
  if (effect.type === 'instant') {
    if (target.hp <= 0 || target.fled) return
    const element = effect.element ?? skill.element ?? 'bless'
    discover(state, target, element)
    const affinity = affinityOf(state, target, element)
    if (affinity === 'null' || affinity === 'drain') {
      pushLog(state, events, { kind: 'null', text: `${target.name} is untouched by ${skill.name}.`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
      return
    }
    let chance = effect.chance ?? skill.instantChance ?? 0.4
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
      return
    }
    if (rng(state) < chance) {
      target.hp = 0
      target.down = false
      pushLog(state, events, { kind: 'instant', text: `${skill.name} instantly defeats ${target.name}!`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
      maybeSatanaelThresholds(state, events)
    } else {
      pushLog(state, events, { kind: 'miss', text: `${skill.name} fails to claim ${target.name}.`, targetUid: target.uid, actorUid: actor.uid, element, skillId: skill.id })
    }
  }
}

/** Returns true if a One More was earned. */
export function executeSkill(state: BattleState, events: BattleEvent[], actor: Combatant, skill: Skill, targetUid?: string, opts: DamageOptions = {}): boolean {
  const targets = targetsFor(state, actor, skill, targetUid)
  const effects = compileEffects(skill)
  const ctx: EffectCtx = { actor, skill, opts, earned: false, lastDamage: 0 }
  const chargeMul = hasDamageEffect(effects) ? consumeCharge(state, events, actor, skill) : 1
  for (const target of targets) {
    ctx.lastDamage = 0
    resolveList(state, events, ctx, target, effects, chargeMul)
  }
  return ctx.earned
}

export function skillCosts(actor: Combatant, skill: Skill, batonRank = 0): { hp: number; sp: number } {
  const hp = skill.hpCostPct ? Math.max(1, Math.round(actor.maxHp * skill.hpCostPct / 100 * (actor.passives.includes('arms-master') ? 0.5 : 1))) : 0
  const rawSp = skill.spCost > 0 ? Math.max(1, Math.round(skill.spCost * (actor.passives.includes('spell-master') ? 0.5 : 1))) : 0
  const sp = rawSp > 0 ? Math.max(1, Math.round(rawSp * batonSpMultiplier(batonRank))) : 0
  return { hp, sp }
}

export function payCost(actor: Combatant, skill: Skill, batonRank = 0): boolean {
  const cost = skillCosts(actor, skill, batonRank)
  if (cost.hp > 0 && actor.hp <= cost.hp) return false
  if (cost.sp > 0 && actor.sp < cost.sp) return false
  actor.hp -= cost.hp
  actor.sp -= cost.sp
  return true
}
