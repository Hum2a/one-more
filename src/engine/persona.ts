import { PERSONA_BY_ID } from '../game/data'
import { pushLog } from './log'
import type { BattleEvent, BattleState, Combatant } from './types'

export function switchPersona(state: BattleState, events: BattleEvent[], actor: Combatant, personaId: string): boolean {
  if (actor.defId !== 'joker' || !actor.personaStock) return false
  if (state.switchedUid === actor.uid) return false
  const persona = actor.personaStock.find((entry) => entry.id === personaId) ?? PERSONA_BY_ID[personaId]
  if (!persona || actor.activePersonaId === persona.id) return false
  actor.activePersonaId = persona.id
  actor.persona = persona.name
  actor.role = persona.role
  actor.stats = { ...persona.stats }
  actor.affinities = { ...persona.affinities }
  actor.skills = [...persona.skills, ...actor.bonusSkills.filter((id) => !persona.skills.includes(id))]
  actor.passives = [...persona.passives]
  actor.personaAccent = persona.accent
  actor.personaGlyph = persona.glyph
  actor.charge = undefined
  actor.barrier = undefined
  state.switchedUid = actor.uid
  pushLog(state, events, { kind: 'switch', text: `Joker switches Persona to ${persona.name}!`, targetUid: actor.uid, actorUid: actor.uid })
  return true
}
