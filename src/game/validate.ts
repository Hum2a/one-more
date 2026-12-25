import { validateShowtimes } from '../engine/showtime'
import { EXAMPLE_BOSSES, ITEM_BY_ID, ITEMS, PARTY, SHADOWS, SKILLS } from './data'
import { AI_BY_SHADOW, BOSS_SCRIPTS, DEFAULT_AI } from './ai-data'
import { GROWTH } from './growth'
import { REACTION_BRANCHES, TALK_PROMPTS } from './talk'
import type { Personality } from './data'

export function validateContent(): string[] {
  const errors = validateShowtimes()
  const units = [...PARTY, ...SHADOWS, ...EXAMPLE_BOSSES]
  for (const unit of units) {
    for (const skillId of unit.skills) {
      if (!SKILLS[skillId]) errors.push(`${unit.id} references missing skill ${skillId}`)
    }
    for (const passive of unit.passives ?? []) {
      if (!SKILLS[passive]) errors.push(`${unit.id} references missing passive ${passive}`)
    }
  }
  for (const item of ITEMS) {
    if (item.stackLimit < 1) errors.push(`${item.id} stackLimit`)
    if (item.slot && item.category !== item.slot) errors.push(`${item.id} slot/category mismatch`)
    for (const passive of item.passives ?? []) {
      if (!SKILLS[passive]) errors.push(`${item.id} missing passive ${passive}`)
    }
  }
  if (!ITEM_BY_ID.medicine) errors.push('medicine missing')
  for (const [id, script] of Object.entries(BOSS_SCRIPTS)) {
    if (script.shadowId !== id) errors.push(`boss script ${id} shadowId`)
    for (const summon of script.summons) {
      if (![...SHADOWS, ...EXAMPLE_BOSSES].some((unit) => unit.id === summon.unitId)) errors.push(`${id} summons unknown ${summon.unitId}`)
    }
    if (script.telegraph) {
      if (!SKILLS[script.telegraph.skillId]) errors.push(`${id} telegraph skill`)
      if (!SKILLS[script.telegraph.followUpSkillId]) errors.push(`${id} follow-up skill`)
    }
  }
  if (DEFAULT_AI.weaknessHunt.normal <= 0) errors.push('default AI')
  for (const id of Object.keys(AI_BY_SHADOW)) {
    if (!units.some((unit) => unit.id === id)) errors.push(`AI for unknown ${id}`)
  }
  const personalities: Personality[] = ['timid', 'gloomy', 'upbeat', 'irritable']
  for (const personality of personalities) {
    if (TALK_PROMPTS[personality].answers.length < 4) errors.push(`${personality} needs 4 answers`)
    if (Object.keys(REACTION_BRANCHES[personality]).length < 4) errors.push(`${personality} needs 4 reaction branches`)
  }
  for (const [id, curve] of Object.entries(GROWTH)) {
    for (const row of curve.learnset) {
      if (!SKILLS[row.skillId]) errors.push(`${id} learnset ${row.skillId}`)
    }
  }
  return errors
}
