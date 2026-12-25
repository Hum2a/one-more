import { SHADOWS, SHADOW_BY_ID, SKILLS } from '../game/data'
import { arcanaOf } from '../game/compendium-data'
import { FUSION_ARCANA, FUSION_CHART, SPECIAL_FUSIONS } from '../game/fusion-data'
import { MAX_PERSONA_SKILLS } from '../game/growth'
import { personaFromShadow } from './combatants'
import type { BattleState, PersonaProgress } from './types'

export interface FusionState {
  recruited: BattleState['recruited']
  compendium: string[]
  personaXp: Record<string, PersonaProgress>
  jokerLevel: number
}
export type FusionRequest = { first: string; second: string; inherit: string[] }
export type FusionPreview = { ok: false; reason: string } | {
  ok: true; resultId: string; name: string; level: number; skills: string[]; inheritable: string[]; slots: number; special: boolean
}
const reject = (reason: string): FusionPreview => ({ ok: false, reason })
const available = (state: FusionState, id: string) => state.recruited.some((card) => card.ownerDefId === 'joker' && card.shadowId === id)
const canUse = (id: string) => Boolean(SHADOW_BY_ID[id] && !SHADOW_BY_ID[id].boss && arcanaOf(id))

export function validateFusionData(): string[] {
  const errors: string[] = []
  for (const a of FUSION_ARCANA) for (const b of FUSION_ARCANA) {
    const c = FUSION_CHART[a]?.[b]
    if (!FUSION_ARCANA.includes(c) || FUSION_CHART[b]?.[a] !== c) errors.push(`invalid/asymmetric fusion pair ${a}/${b}`)
  }
  for (const recipe of SPECIAL_FUSIONS) {
    if (!recipe.ingredients.every(canUse) || !canUse(recipe.result) || new Set(recipe.ingredients).size !== 2 || recipe.ingredients.some((id) => String(id) === recipe.result)) errors.push('invalid special fusion')
  }
  return errors
}

/** Preview and execution share this single deterministic rule. Permanent Arsène cannot be consumed. */
export function previewFusion(state: FusionState, request: FusionRequest): FusionPreview {
  const { first, second } = request
  if (first === second || !canUse(first) || !canUse(second) || !available(state, first) || !available(state, second)) return reject('Choose two distinct Personas from Joker’s stored stock.')
  const a = arcanaOf(first)!, b = arcanaOf(second)!
  const special = SPECIAL_FUSIONS.find((recipe) => recipe.ingredients.some((id) => id === first) && recipe.ingredients.some((id) => id === second))
  const desiredLevel = Math.ceil(((SHADOW_BY_ID[first].tier ?? 1) + (SHADOW_BY_ID[second].tier ?? 1)) / 2)
  const candidate = special ? SHADOW_BY_ID[special.result] : SHADOWS.filter((shadow) => !shadow.boss && shadow.id !== first && shadow.id !== second && !available(state, shadow.id) && arcanaOf(shadow.id) === FUSION_CHART[a][b] && (shadow.tier ?? 1) >= desiredLevel)
    .sort((x, y) => (x.tier ?? 1) - (y.tier ?? 1) || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))[0]
  if (!candidate || candidate.id === first || candidate.id === second || available(state, candidate.id)) return reject('No eligible result is available for that pair.')
  const level = candidate.tier ?? 1
  if (level > state.jokerLevel) return reject(`Joker must reach level ${level} for this result.`)
  const baseSkills = personaFromShadow(candidate).skills.slice(0, MAX_PERSONA_SKILLS)
  const parentSkills = [first, second].flatMap((id) => state.personaXp[id]?.skills ?? personaFromShadow(SHADOW_BY_ID[id]).skills)
  const inheritable = [...new Set(parentSkills)].filter((id) => !!SKILLS[id] && SKILLS[id].kind !== 'charge' && SKILLS[id].kind !== 'passive' && !baseSkills.includes(id))
  const slots = MAX_PERSONA_SKILLS - baseSkills.length
  const chosen = [...new Set(request.inherit)]
  if (chosen.length !== request.inherit.length || chosen.length > slots || chosen.some((id) => !inheritable.includes(id))) return reject('The selected skills exceed limits or cannot be inherited.')
  return { ok: true, resultId: candidate.id, name: candidate.name, level, skills: [...baseSkills, ...chosen], inheritable, slots, special: !!special }
}

export function executeFusion(state: FusionState, request: FusionRequest): { preview: FusionPreview; state: FusionState } {
  const preview = previewFusion(state, request)
  if (!preview.ok) return { preview, state }
  const { first, second } = request
  const recruited = state.recruited.filter((card) => card.shadowId !== first && card.shadowId !== second && card.shadowId !== preview.resultId)
  recruited.push({ shadowId: preview.resultId, shadowName: preview.name, skillId: SHADOW_BY_ID[preview.resultId].skills[0], ownerDefId: 'joker' })
  return { preview, state: {
    ...state, recruited, compendium: [...new Set([...state.compendium, preview.resultId])],
    personaXp: { ...state.personaXp, [preview.resultId]: { id: preview.resultId, level: preview.level, xp: 0, skills: preview.skills } },
  } }
}

/** Retire only a stored, non-permanent Persona; the registry and learned skills remain. */
export function retirePersona(state: FusionState, id: string): FusionState {
  if (!available(state, id) || id === 'arsene') return state
  return { ...state, recruited: state.recruited.filter((card) => !(card.shadowId === id && card.ownerDefId === 'joker')) }
}

export function suggestFusion(state: FusionState): FusionRequest | null {
  const ids = state.recruited.filter((card) => card.ownerDefId === 'joker').map((card) => card.shadowId)
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const request = { first: ids[i], second: ids[j], inherit: [] }
    if (previewFusion(state, request).ok) return request
  }
  return null
}
