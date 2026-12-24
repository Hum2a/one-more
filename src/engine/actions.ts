import { CONSUMABLES, ITEM_BY_ID, ITEMS, SKILLS, UNIT_BY_ID, type Skill } from '../game/data'
import { TALK_PROMPTS } from '../game/talk'
import { forcedAilmentAction } from './ailments'
import { analyzeTarget } from './affinity'
import { formatYen } from './format'
import { pushLog } from './log'
import { demandYen, groupYen, moodOf, negotiationChance, reactionCopy } from './negotiation'
import { personaFromShadow } from './combatants'
import { switchPersona } from './persona'
import { rng } from './rng'
import { activeCombatant, findCombatant, living } from './selectors'
import { GUN_ATTACK, BASIC_ATTACK, executeSkill, payCost } from './skills'
import { advanceTurn, afterAction, escapeChance } from './turn'
import { resolveLearn } from './xp'
import type { Action, BattleEvent, BattleState, Combatant } from './types'

function noteHistory(state: BattleState, target: Combatant, success: boolean) {
  const current = state.negotiationHistory[target.defId] ?? { attempts: 0, successes: 0 }
  current.attempts += 1
  if (success) current.successes += 1
  state.negotiationHistory[target.defId] = current
}

function recruitShadow(state: BattleState, events: BattleEvent[], actor: Combatant, target: Combatant) {
  const owner = state.party.find((member) => member.defId === 'joker' && member.hp > 0) ?? actor
  const candidates = target.skills.filter((skillId) => !owner.skills.includes(skillId) && SKILLS[skillId]?.kind !== 'charge')
  const joker = state.party.find((member) => member.defId === 'joker')
  if (joker?.personaStock && !joker.personaStock.some((persona) => persona.id === target.defId) && !state.recruited.some((card) => card.shadowId === target.defId)) {
    const skillId = candidates[0] ?? target.skills[0]
    joker.personaStock.push(personaFromShadow(UNIT_BY_ID[target.defId]))
    state.recruited.push({ shadowId: target.defId, shadowName: target.name, skillId, ownerDefId: 'joker' })
    if (!state.compendium.includes(target.defId)) state.compendium.push(target.defId)
    pushLog(state, events, { kind: 'negotiate', text: `${target.name} joins Joker's Persona stock! Switch to it from the Persona menu.`, targetUid: target.uid })
    return
  }
  if (candidates.length && !state.recruited.some((card) => card.shadowId === target.defId)) {
    const skillId = candidates[Math.floor(rng(state) * candidates.length)]
    owner.skills.push(skillId)
    owner.bonusSkills.push(skillId)
    state.recruited.push({ shadowId: target.defId, shadowName: target.name, skillId, ownerDefId: owner.defId })
    if (!state.compendium.includes(target.defId)) state.compendium.push(target.defId)
    pushLog(state, events, { kind: 'negotiate', text: `${target.name} becomes a Persona card! ${owner.name} gains ${SKILLS[skillId].name} for this run.`, targetUid: target.uid })
    return
  }
  const yen = demandYen(state, target)
  state.stats.yenEarned += yen
  pushLog(state, events, { kind: 'negotiate', text: `${target.name} already lent its power, so it leaves ¥${formatYen(yen)} instead.`, targetUid: target.uid, amount: yen })
}

export function applyAction(input: BattleState, action: Action): { state: BattleState; events: BattleEvent[] } {
  const state = structuredClone(input)
  const events: BattleEvent[] = []
  if (action.type === 'learn-skill') {
    resolveLearn(state, events, action.forgetSkillId)
    return { state, events }
  }
  if (state.phase === 'won' || state.phase === 'lost' || state.phase === 'escaped') return { state, events }
  const actor = activeCombatant(state)

  if (action.type === 'all-out' || action.type === 'spare' || action.type === 'negotiate') {
    if (state.phase !== 'holdup') return { state, events }
    if (action.type === 'all-out') {
      state.stats.allOuts++
      const attackers = living(state.party)
      const power = 55 + attackers.reduce((sum, c) => sum + c.stats.st, 0) / attackers.length
      pushLog(state, events, { kind: 'all-out', text: 'All-Out Attack!' })
      for (const enemy of living(state.enemies)) {
        const amount = Math.max(1, Math.round(power * (0.85 + rng(state) * 0.3) * (50 / (50 + enemy.stats.en)) * 1.4))
        enemy.hp = Math.max(0, enemy.hp - amount)
        state.stats.damageDealt += amount
        pushLog(state, events, { kind: 'damage', text: `${enemy.name} takes ${amount} from the All-Out Attack.`, targetUid: enemy.uid, amount })
      }
    } else if (action.type === 'negotiate') {
      const target = findCombatant(state, action.targetUid)
      if (!target || target.side !== 'enemy' || target.boss || target.hp <= 0 || target.fled) return { state, events }
      if (action.demand === 'talk') {
        const personality = target.personality ?? 'gloomy'
        const prompt = TALK_PROMPTS[personality]
        const answer = prompt.answers.find((entry) => entry.id === action.answerId)
        if (!answer) {
          state.pendingTalkUid = target.uid
          pushLog(state, events, { kind: 'negotiate', text: `${target.name}: ${prompt.question}`, targetUid: target.uid })
          return { state, events }
        }
        state.moods[target.uid] = answer.mood
        state.talkBonus[target.uid] = (state.talkBonus[target.uid] ?? 0) + answer.chanceDelta
        state.pendingTalkUid = undefined
        pushLog(state, events, { kind: 'negotiate', text: answer.reply, targetUid: target.uid })
        return { state, events }
      }
      const chance = negotiationChance(state, target, action.demand)
      if (rng(state) < chance) {
        state.stats.negotiationsWon++
        noteHistory(state, target, true)
        if (action.demand === 'group') {
          const yen = Math.round(groupYen(state) * (0.85 + rng(state) * 0.45))
          state.stats.yenEarned += yen
          for (const enemy of living(state.enemies)) {
            if (enemy.boss) continue
            enemy.fled = true
            enemy.down = false
          }
          pushLog(state, events, { kind: 'negotiate', text: `The pack folds. They leave ¥${formatYen(yen)} and scatter.`, amount: yen })
        } else {
          target.fled = true
          target.down = false
          if (action.demand === 'money') {
            const yen = Math.round(demandYen(state, target) * (0.85 + rng(state) * 0.45))
            state.stats.yenEarned += yen
            pushLog(state, events, { kind: 'negotiate', text: `${target.name} hands over ¥${formatYen(yen)} and slips away. ${reactionCopy(target, 'money')}`, targetUid: target.uid, amount: yen })
          } else if (action.demand === 'item') {
            const loot = CONSUMABLES.map((item) => item.id)
            const itemId = loot[Math.floor(rng(state) * loot.length)]
            state.items[itemId] = (state.items[itemId] ?? 0) + 1
            const item = ITEMS.find((i) => i.id === itemId)
            pushLog(state, events, { kind: 'negotiate', text: `${target.name} gives up a ${item?.name ?? 'gift'} and slips away. ${reactionCopy(target, 'item')}`, targetUid: target.uid })
          } else {
            pushLog(state, events, { kind: 'negotiate', text: reactionCopy(target, 'recruit'), targetUid: target.uid })
            recruitShadow(state, events, actor, target)
          }
        }
        for (const enemy of living(state.enemies)) enemy.down = false
        advanceTurn(state, events)
        return { state, events }
      }
      noteHistory(state, target, false)
      pushLog(state, events, { kind: 'negotiate', text: `${target.name} refuses! The shadows scramble up angry. ${reactionCopy(target, 'refuse')}`, targetUid: target.uid })
      for (const enemy of living(state.enemies)) enemy.down = false
      if (target.personality === 'irritable' || moodOf(state, target) === 'angry') target.buffs.atk = { stage: 1, turns: 3 }
      if (target.personality === 'timid' && rng(state) < 0.2) {
        target.fled = true
        pushLog(state, events, { kind: 'negotiate', text: `${target.name} panics and flees!`, targetUid: target.uid })
      }
      const freeTurns = living(state.enemies).map((enemy) => enemy.uid)
      state.queue.splice(state.queueIndex + 1, 0, ...freeTurns)
      advanceTurn(state, events)
      return { state, events }
    } else {
      pushLog(state, events, { kind: 'info', text: 'The party lets the shadows scramble up.' })
    }
    for (const enemy of living(state.enemies)) enemy.down = false
    advanceTurn(state, events)
    return { state, events }
  }

  if (state.phase !== 'player') return { state, events }
  if (action.type === 'analyze') {
    const target = findCombatant(state, action.targetUid)
    if (target && target.side === 'enemy') {
      analyzeTarget(state, target)
      const weak = Object.entries(target.discovered).filter(([, v]) => v === 'weak').map(([k]) => k)
      pushLog(state, events, { kind: 'info', text: `Analysis: ${target.name}${weak.length ? ` is weak to ${weak.join(', ')}` : ' has no obvious weakness'}.`, targetUid: target.uid, actorUid: actor.uid })
    }
    return { state, events }
  }
  if (action.type === 'switch') {
    switchPersona(state, events, actor, action.personaId)
    return { state, events }
  }
  state.stats.turnsTaken++
  if (forcedAilmentAction(state, events, actor)) return { state, events }
  if (action.type === 'escape') {
    const chance = escapeChance(state)
    if (chance <= 0) {
      pushLog(state, events, { kind: 'info', text: 'There is no escaping a boss!' })
      state.stats.turnsTaken--
      return { state, events }
    }
    if (rng(state) < chance) {
      state.phase = 'escaped'
      pushLog(state, events, { kind: 'escape', text: 'The party slips away into the dark…', actorUid: actor.uid })
    } else {
      pushLog(state, events, { kind: 'escape', text: 'Couldn’t escape!', actorUid: actor.uid })
      advanceTurn(state, events)
    }
    return { state, events }
  }

  if (action.type === 'baton') {
    if (!state.pendingOneMore) return { state, events }
    const target = findCombatant(state, action.targetUid)
    if (!target || target.side !== 'party' || target.hp <= 0 || target.uid === actor.uid) return { state, events }
    if (state.actedUids.includes(target.uid)) return { state, events }
    if (!state.actedUids.includes(actor.uid)) state.actedUids.push(actor.uid)
    // The recipient takes their turn now, so drop their later queue slot.
    const laterSlot = state.queue.indexOf(target.uid, state.queueIndex + 1)
    if (laterSlot >= 0) state.queue.splice(laterSlot, 1)
    state.activeUid = target.uid
    state.switchedUid = undefined
    state.pendingOneMore = false
    state.batonRank = Math.min(3, state.batonRank + 1)
    target.sp = Math.min(target.maxSp, target.sp + 10 * state.batonRank)
    pushLog(state, events, { kind: 'baton', text: `Baton Pass to ${target.name}! (Rank ${state.batonRank} — power up, SP restored)`, targetUid: target.uid })
    return { state, events }
  }

  if (action.type === 'guard') {
    actor.guarding = true
    actor.sp = Math.min(actor.maxSp, actor.sp + 5)
    pushLog(state, events, { kind: 'guard', text: `${actor.name} guards.`, targetUid: actor.uid })
    advanceTurn(state, events)
    return { state, events }
  }

  if (action.type === 'item') {
    if ((state.items[action.itemId] ?? 0) <= 0) return { state, events }
    const def = ITEM_BY_ID[action.itemId]
    if (!def || (def.category !== 'consumable' && def.category !== 'ammo')) return { state, events }
    const target = findCombatant(state, action.targetUid)
    if (!target) return { state, events }
    state.items[action.itemId]--
    if (def.reload) {
      const amount = Math.min(def.reload, target.maxAmmo - target.ammo)
      target.ammo += amount
      pushLog(state, events, { kind: 'item', text: `${actor.name} reloads ${target.name} with ${def.name} (+${amount} ammo).`, targetUid: target.uid, amount })
    } else if (def.revive) {
      target.hp = Math.max(target.hp, Math.round(target.maxHp / 2))
      target.down = false
      pushLog(state, events, { kind: 'item', text: `${actor.name} revives ${target.name} with a ${def.name}!`, targetUid: target.uid })
    } else if (def.cure) {
      target.status = undefined
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses ${def.name} on ${target.name}; the ailment clears.`, targetUid: target.uid })
    } else if (def.fullHeal) {
      const amount = target.maxHp - target.hp
      target.hp = target.maxHp
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses ${def.name} on ${target.name} (+${amount} HP).`, targetUid: target.uid, amount })
    } else if (def.healHp) {
      const amount = Math.min(target.maxHp - target.hp, def.healHp)
      target.hp += amount
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses ${def.name} on ${target.name} (+${amount} HP).`, targetUid: target.uid, amount })
    } else if (def.healSp) {
      const amount = Math.min(target.maxSp - target.sp, def.healSp)
      target.sp += amount
      pushLog(state, events, { kind: 'item', text: `${actor.name} uses ${def.name} on ${target.name} (+${amount} SP).`, targetUid: target.uid, amount })
    }
    afterAction(state, events, actor, false)
    return { state, events }
  }

  if (action.type === 'gun' || action.type === 'down-shot') {
    if (action.type === 'down-shot' && state.downShotUsed) {
      pushLog(state, events, { kind: 'info', text: 'Down Shot has already been used this battle.' })
      return { state, events }
    }
    if (actor.ammo <= 0) {
      pushLog(state, events, { kind: 'info', text: `${actor.name} is out of ammo!` })
      return { state, events }
    }
    actor.ammo--
    if (action.type === 'down-shot') state.downShotUsed = true
    const gunSkill: Skill = { ...GUN_ATTACK, name: action.type === 'down-shot' ? 'Down Shot' : 'Gun', power: actor.gunPower }
    pushLog(state, events, { kind: 'gun', text: `${actor.name} fires${action.type === 'down-shot' ? ' a Down Shot' : ''}! (${actor.ammo} ammo left)`, actorUid: actor.uid, targetUid: action.targetUid, element: 'gun' })
    const earned = executeSkill(state, events, actor, gunSkill, action.targetUid, { guaranteedDown: action.type === 'down-shot' })
    afterAction(state, events, actor, earned)
    return { state, events }
  }
  const skill = action.type === 'attack' ? BASIC_ATTACK : action.type === 'skill' ? SKILLS[action.skillId] : undefined
  if (!skill) return { state, events }
  if (action.type === 'skill' && !payCost(actor, skill)) {
    pushLog(state, events, { kind: 'info', text: `${actor.name} can't pay the cost of ${skill.name}.` })
    return { state, events }
  }
  const earned = executeSkill(state, events, actor, skill, action.targetUid)
  afterAction(state, events, actor, earned)
  return { state, events }
}
