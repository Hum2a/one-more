import { SKILLS } from '../game/data'
import { rewardMultiplier } from './difficulty'
import { DEFAULT_GROWTH, MAX_LEVEL, MAX_PERSONA_SKILLS, battleXpFor, growthFor, xpToNext } from '../game/growth'
import { pushLog } from './log'
import type { BattleEvent, BattleState, Combatant, PendingLearn, PersonaProgress, ThiefProgress } from './types'

export function seedPersonaProgress(id: string, skills: string[], saved?: PersonaProgress): PersonaProgress {
  return saved ?? { id, level: 1, xp: 0, skills: [...skills] }
}

export function seedThiefProgress(id: string, saved?: ThiefProgress): ThiefProgress {
  return saved ?? { id, level: 1, xp: 0 }
}

function applyGrowth(unit: Combatant, fromLevel: number, toLevel: number, curveId: string) {
  const curve = growthFor(curveId)
  for (let level = fromLevel + 1; level <= toLevel; level++) {
    unit.stats.st += curve.perLevel.st
    unit.stats.ma += curve.perLevel.ma
    unit.stats.en += curve.perLevel.en
    unit.stats.ag += curve.perLevel.ag
    unit.stats.lu += curve.perLevel.lu
    unit.maxHp += 8 + curve.perLevel.en * 2
    unit.maxSp += 3 + curve.perLevel.ma
  }
  unit.hp = unit.maxHp
  unit.sp = unit.maxSp
  unit.level = toLevel
}

export function applySavedProgress(state: BattleState) {
  for (const member of state.party) {
    const thief = state.thiefXp[member.defId] ?? seedThiefProgress(member.defId)
    state.thiefXp[member.defId] = thief
    if (thief.level > 1) applyGrowth(member, 1, thief.level, member.defId)
    member.xp = thief.xp
    if (member.personaStock) {
      for (const persona of member.personaStock) {
        const saved = state.personaXp[persona.id] ?? seedPersonaProgress(persona.id, persona.skills)
        state.personaXp[persona.id] = saved
        persona.skills = [...saved.skills]
        if (member.activePersonaId === persona.id) {
          member.skills = [...persona.skills, ...member.bonusSkills.filter((id) => !persona.skills.includes(id))]
        }
      }
    }
  }
}

function grantXp(progress: { level: number; xp: number }, amount: number): { levels: number; leftover: number } {
  let xp = progress.xp + amount
  let level = progress.level
  let gained = 0
  while (level < MAX_LEVEL && xp >= xpToNext(level)) {
    xp -= xpToNext(level)
    level++
    gained++
  }
  progress.xp = xp
  progress.level = level
  return { levels: gained, leftover: xp }
}

function queueLearn(state: BattleState, events: BattleEvent[], owner: Combatant, personaId: string, skills: string[], newSkill: string) {
  const skill = SKILLS[newSkill]
  if (!skill || skills.includes(newSkill)) return
  if (skills.length < MAX_PERSONA_SKILLS) {
    skills.push(newSkill)
    pushLog(state, events, { kind: 'learn', text: `${owner.name}’s ${personaId} learns ${skill.name}!`, actorUid: owner.uid, skillId: newSkill })
    return
  }
  if (!state.pendingLearn) {
    const pending: PendingLearn = { ownerUid: owner.uid, personaId, skillId: newSkill, skillName: skill.name }
    state.pendingLearn = pending
    pushLog(state, events, { kind: 'learn', text: `${skill.name} is ready, but ${personaId} already holds ${MAX_PERSONA_SKILLS} skills. Choose one to forget.`, actorUid: owner.uid, skillId: newSkill })
  }
}

export function awardBattleXp(state: BattleState, events: BattleEvent[]) {
  if (state.xpAwarded || state.phase !== 'won') return
  state.xpAwarded = true
  const defeated = state.enemies.filter((enemy) => !enemy.fled)
  const total = Math.round(defeated.reduce((sum, enemy) => sum + battleXpFor(enemy.tier, !!enemy.boss, state.difficulty), 0) * rewardMultiplier(state.difficultyRules))
  if (total <= 0) return
  pushLog(state, events, { kind: 'info', text: `The party earns ${total} EXP.` })
  for (const member of state.party) {
    const thief = state.thiefXp[member.defId] ?? seedThiefProgress(member.defId)
    const before = thief.level
    grantXp(thief, total)
    state.thiefXp[member.defId] = thief
    member.xp = thief.xp
    if (thief.level > before) {
      applyGrowth(member, before, thief.level, member.defId)
      member.hp = member.maxHp
      member.sp = member.maxSp
      pushLog(state, events, { kind: 'level-up', text: `${member.name} reaches level ${thief.level}!`, targetUid: member.uid })
      const curve = growthFor(member.defId)
      for (const row of curve.learnset) {
        if (row.level > before && row.level <= thief.level) queueLearn(state, events, member, member.defId, member.skills, row.skillId)
      }
    }
    const personaId = member.activePersonaId
    if (personaId && member.personaStock) {
      const persona = member.personaStock.find((entry) => entry.id === personaId)
      if (persona) {
        const saved = state.personaXp[personaId] ?? seedPersonaProgress(personaId, persona.skills)
        const pBefore = saved.level
        grantXp(saved, total)
        state.personaXp[personaId] = saved
        if (saved.level > pBefore) {
          pushLog(state, events, { kind: 'level-up', text: `${persona.name} reaches level ${saved.level}!`, targetUid: member.uid })
          const curve = growthFor(personaId)
          for (const row of curve.learnset) {
            if (row.level > pBefore && row.level <= saved.level) queueLearn(state, events, member, personaId, saved.skills, row.skillId)
          }
          persona.skills = [...saved.skills]
          member.skills = [...persona.skills, ...member.bonusSkills.filter((id) => !persona.skills.includes(id))]
        }
      }
    }
  }
}

export function resolveLearn(state: BattleState, events: BattleEvent[], forgetSkillId?: string): boolean {
  const pending = state.pendingLearn
  if (!pending) return false
  const owner = state.party.find((member) => member.uid === pending.ownerUid)
  const saved = state.personaXp[pending.personaId]
  const skills = saved?.skills ?? owner?.skills
  if (!owner || !skills) {
    state.pendingLearn = undefined
    return true
  }
  if (forgetSkillId) {
    const idx = skills.indexOf(forgetSkillId)
    if (idx < 0) return false
    const dropped = SKILLS[forgetSkillId]?.name ?? forgetSkillId
    skills.splice(idx, 1, pending.skillId)
    pushLog(state, events, { kind: 'learn', text: `${owner.name} forgets ${dropped} and learns ${pending.skillName}.`, actorUid: owner.uid, skillId: pending.skillId })
  } else if (skills.length < MAX_PERSONA_SKILLS) {
    skills.push(pending.skillId)
    pushLog(state, events, { kind: 'learn', text: `${owner.name} learns ${pending.skillName}.`, actorUid: owner.uid, skillId: pending.skillId })
  } else {
    pushLog(state, events, { kind: 'learn', text: `${owner.name} lets ${pending.skillName} slip away.`, actorUid: owner.uid })
  }
  const persona = owner.personaStock?.find((entry) => entry.id === pending.personaId)
  if (persona && saved) persona.skills = [...saved.skills]
  if (owner.activePersonaId === pending.personaId && persona) {
    owner.skills = [...persona.skills, ...owner.bonusSkills.filter((id) => !persona.skills.includes(id))]
  } else if (!persona) {
    owner.skills = [...skills]
  }
  state.pendingLearn = undefined
  return true
}

export { DEFAULT_GROWTH, xpToNext, battleXpFor, MAX_PERSONA_SKILLS }
