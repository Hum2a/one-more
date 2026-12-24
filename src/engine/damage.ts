import { AILMENT_ELEMENT, AILMENT_RULES, SHADOW_BY_ID, TECHNICAL_AGAINST, type Ailment, type Skill } from '../game/data'
import { affinityOf, discover } from './affinity'
import { batonDamageMultiplier } from './baton'
import { makeCombatant } from './combatants'
import { tryInflictAilment } from './inflict'
import { pushLog } from './log'
import { rng } from './rng'
import type { BattleEvent, BattleState, Combatant, DamageOptions, HitResult } from './types'

export function maybeSatanaelThresholds(state: BattleState, events: BattleEvent[]) {
  const boss = state.enemies.find((e) => e.defId === 'satanael' && e.hp > 0)
  if (!boss) return
  const ratio = boss.hp / boss.maxHp
  const thresholds = [0.66, 0.33]
  while ((boss.summonedAdds ?? 0) < thresholds.length && ratio <= thresholds[boss.summonedAdds ?? 0]) {
    const addId = (boss.summonedAdds ?? 0) === 0 ? 'slime' : 'jack-frost'
    const add = makeCombatant(SHADOW_BY_ID[addId], 'enemy', state.enemies.length, state.difficulty)
    state.enemies.push(add)
    state.queue.splice(state.queueIndex + 1, 0, add.uid)
    boss.summonedAdds = (boss.summonedAdds ?? 0) + 1
    pushLog(state, events, { kind: 'summon', text: `Satanael calls another rebel — ${add.name} takes the field!`, targetUid: add.uid })
  }
  if (ratio <= 0.3 && !boss.enraged) {
    boss.enraged = true
    boss.buffs.atk = { stage: 1, turns: 99 }
    pushLog(state, events, { kind: 'buff', text: 'Satanael’s rebellion peaks — attack rises!', targetUid: boss.uid })
  }
}

function accMod(unit: Combatant, field: 'accPenalty' | 'accBonusVs'): number {
  if (!unit.status) return 0
  return AILMENT_RULES[unit.status.kind][field] ?? 0
}

export function dealDamage(state: BattleState, events: BattleEvent[], attacker: Combatant, target: Combatant, skill: Skill, multiplier = 1, opts: DamageOptions = {}): HitResult {
  const element = skill.element ?? 'phys'
  const result: HitResult = { downed: false, crit: false, weak: false, technical: false, amount: 0 }
  const isPhysical = element === 'phys' || element === 'gun'
  // Accuracy / evasion — hit/evade lives on the same atk/def/agi buff stages.
  let acc = skill.accuracy + (attacker.buffs.agi.stage - target.buffs.agi.stage) * 8
    + (attacker.stats.ag - target.stats.ag) * 0.4
  acc -= accMod(attacker, 'accPenalty')
  acc += accMod(target, 'accBonusVs')
  if (target.passives.includes(`dodge-${element}`)) acc -= 30
  if (!isPhysical && element !== 'almighty' && target.passives.includes('angelic-grace')) acc -= 15
  if (target.guarding) acc -= 0 // guarding blocks knockdown, not the hit itself
  if (!opts.guaranteedDown && rng(state) * 100 > Math.max(20, Math.min(99, acc))) {
    pushLog(state, events, { kind: 'miss', text: `${attacker.name}'s ${skill.name} misses ${target.name}.`, targetUid: target.uid, actorUid: attacker.uid, element, skillId: skill.id })
    return result
  }
  discover(state, target, element)
  const affinity = element === 'almighty' ? undefined : affinityOf(state, target, element)
  if (affinity === 'null') {
    pushLog(state, events, { kind: 'null', text: `${target.name} nullifies ${skill.name}.`, targetUid: target.uid, actorUid: attacker.uid, element, skillId: skill.id })
    return result
  }
  const atkStat = isPhysical ? attacker.stats.st : attacker.stats.ma
  const power = skill.power * multiplier
  let damage = power * (0.75 + atkStat / 60) * (50 / (50 + target.stats.en))
  damage *= 1 + 0.4 * attacker.buffs.atk.stage
  damage *= 1 - 0.3 * target.buffs.def.stage
  if (attacker.side === 'party') damage *= batonDamageMultiplier(state.batonRank)
  if (attacker.status) {
    const dealt = AILMENT_RULES[attacker.status.kind].damageDealtMod
    if (dealt && (attacker.status.kind !== 'rage' || isPhysical)) damage *= dealt
  }
  if (target.status?.kind && AILMENT_RULES[target.status.kind].damageTakenMod) {
    damage *= AILMENT_RULES[target.status.kind].damageTakenMod ?? 1
  }
  damage *= 0.9 + rng(state) * 0.2

  const technical = !!target.status && TECHNICAL_AGAINST[target.status.kind].includes(element)
  if (technical) { damage *= 1.8; result.technical = true }
  if (affinity === 'weak') { damage *= 1.5; result.weak = true }
  if (affinity === 'resist') damage *= 0.5

  let critChance = isPhysical ? 0.05 + attacker.stats.lu / 400 + (skill.critBonus ?? 0) : 0.02 + attacker.stats.lu / 600
  if (attacker.passives.includes('apt-pupil') && isPhysical) critChance += 0.1
  if (isPhysical && target.status && ['sleep', 'freeze', 'shock'].includes(target.status.kind)) critChance += 0.25
  if (attacker.status?.kind === 'rage' && isPhysical) critChance += 0.1
  result.crit = rng(state) < critChance
  if (result.crit) damage *= 1.5
  if (target.guarding) damage *= 0.5
  const amount = Math.max(1, Math.round(damage))
  result.amount = amount

  // Barriers reflect one hit (Almighty and instant-kill ignore them).
  const barrierKind = isPhysical ? 'phys' : 'magic'
  if (element !== 'almighty' && target.barrier === barrierKind) {
    target.barrier = undefined
    attacker.hp = Math.max(0, attacker.hp - amount)
    pushLog(state, events, { kind: 'barrier', text: `${target.name}'s ${barrierKind === 'phys' ? 'Tetrakarn' : 'Makarakarn'} reflects ${skill.name} back at ${attacker.name} for ${amount}!`, targetUid: attacker.uid, actorUid: target.uid, amount, element, skillId: skill.id })
    return result
  }
  if (affinity === 'drain') {
    const healed = Math.min(target.maxHp - target.hp, amount)
    target.hp += healed
    pushLog(state, events, { kind: 'drain', text: `${target.name} drains ${skill.name} and recovers ${healed} HP.`, targetUid: target.uid, actorUid: attacker.uid, amount: healed, element, skillId: skill.id })
    return result
  }
  if (affinity === 'repel') {
    attacker.hp = Math.max(0, attacker.hp - amount)
    pushLog(state, events, { kind: 'repel', text: `${target.name} repels ${skill.name} back at ${attacker.name} for ${amount}!`, targetUid: attacker.uid, actorUid: target.uid, amount, element, skillId: skill.id })
    return result
  }

  const wasDown = target.down
  const affliction = target.status
  target.hp = Math.max(0, target.hp - amount)
  if (attacker.side === 'party') state.stats.damageDealt += amount
  const tags = [result.weak ? 'WEAK' : '', result.crit ? 'CRITICAL' : '', result.technical ? 'TECHNICAL' : '', affinity === 'resist' ? 'RESIST' : ''].filter(Boolean).join(' · ')
  pushLog(state, events, {
    kind: result.weak ? 'weak' : result.crit ? 'crit' : result.technical ? 'technical' : affinity === 'resist' ? 'resist' : 'damage',
    text: `${attacker.name} hits ${target.name} with ${skill.name} for ${amount}${tags ? ` (${tags})` : ''}.`,
    targetUid: target.uid, actorUid: attacker.uid, amount, element, skillId: skill.id,
  })
  if (affliction && target.hp > 0) {
    const rule = AILMENT_RULES[affliction.kind]
    const breakFreeze = affliction.kind === 'freeze' && isPhysical
    if (rule.removedByHit || breakFreeze) {
      target.status = undefined
      pushLog(state, events, { kind: 'info', text: affliction.kind === 'sleep' ? `${target.name} wakes up!` : `${target.name} breaks out of the ${affliction.kind}!`, targetUid: target.uid })
    }
  }

  maybeSatanaelThresholds(state, events)
  // Ailment rider (elemental skills can inflict their matching ailment)
  const ailment = skill.ailment ?? (['fire', 'elec', 'ice'].includes(element) ? (Object.keys(AILMENT_ELEMENT) as Ailment[]).find((a) => AILMENT_ELEMENT[a] === element) : undefined)
  const ailmentChance = skill.ailmentChance ?? 0.12
  if (ailment && target.hp > 0) {
    tryInflictAilment(state, events, attacker, target, ailment, ailmentChance, skill, { silentFail: true })
  }

  if (target.side !== attacker.side && target.hp > 0 && !wasDown && !target.guarding && (result.weak || result.crit || result.technical || opts.guaranteedDown)) {
    target.down = true
    result.downed = true
    pushLog(state, events, { kind: 'down', text: `${target.name} is knocked down!`, targetUid: target.uid, actorUid: attacker.uid })
  }
  // Counter passives answer physical/gun hits.
  if (!opts.counter && isPhysical && target.hp > 0 && attacker.hp > 0 && !target.down) {
    const counterChance = target.passives.includes('high-counter') ? 0.3 : target.passives.includes('counter') ? 0.15 : 0
    if (counterChance > 0 && rng(state) < counterChance) {
      const counterSkill: Skill = { id: 'counter-attack', name: target.passives.includes('high-counter') ? 'High Counter' : 'Counter', kind: 'damage', element: 'phys', power: target.passives.includes('high-counter') ? 58 : 44, spCost: 0, accuracy: 100, target: 'enemy', blurb: '' }
      pushLog(state, events, { kind: 'counter', text: `${target.name} counters!`, targetUid: target.uid, actorUid: target.uid })
      dealDamage(state, events, target, attacker, counterSkill, 1, { counter: true })
    }
  }
  return result
}
