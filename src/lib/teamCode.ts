import { ITEM_BY_ID, PARTY_BY_ID, PERSONA_BY_ID, SKILLS, type EquipSlot } from '../game/data'
import type { EquipmentLoadout } from '../engine/types'

export interface TeamCode {
  version: 1
  team: string[]
  loadouts: Record<string, EquipmentLoadout>
  jokerPersonaId?: string
  jokerStockIds?: string[]
  jokerSkillIds?: string[]
}

const SLOTS: EquipSlot[] = ['melee', 'gun', 'armour', 'accessory']

/** A portable plan containing ids only; inventory and earned progress never travel with it. */
export function parseTeamCode(text: string): TeamCode {
  let parsed: unknown
  try { parsed = JSON.parse(text.trim()) } catch { throw new Error('Team code is not valid JSON.') }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Team code must be an object.')
  const raw = parsed as Record<string, unknown>
  if (raw.version !== 1) throw new Error('Unsupported team code version.')
  if (!Array.isArray(raw.team) || (raw.team.length < 1 || raw.team.length > 4) ||
      raw.team.some((id) => typeof id !== 'string' || !Object.hasOwn(PARTY_BY_ID, id)) ||
      new Set(raw.team).size !== raw.team.length) throw new Error('Choose one to four distinct roster members.')
  if (!raw.loadouts || typeof raw.loadouts !== 'object' || Array.isArray(raw.loadouts)) throw new Error('Invalid loadouts.')
  const team = raw.team as string[]
  const loadouts: Record<string, EquipmentLoadout> = {}
  for (const [owner, value] of Object.entries(raw.loadouts)) {
    if (!team.includes(owner) || !value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Unknown loadout owner.')
    const equipment: EquipmentLoadout = {}
    for (const [slot, id] of Object.entries(value)) {
      if (!SLOTS.includes(slot as EquipSlot) || typeof id !== 'string' || ITEM_BY_ID[id]?.slot !== slot) throw new Error('Unknown equipment or mismatched slot.')
      equipment[slot as EquipSlot] = id
    }
    loadouts[owner] = equipment
  }
  if (raw.jokerPersonaId !== undefined &&
      (!team.includes('joker') || typeof raw.jokerPersonaId !== 'string' || !Object.hasOwn(PERSONA_BY_ID, raw.jokerPersonaId))) {
    throw new Error('Unknown Joker Persona.')
  }
  if (raw.jokerStockIds !== undefined && (!team.includes('joker') || !Array.isArray(raw.jokerStockIds) ||
      raw.jokerStockIds.length < 1 || raw.jokerStockIds.length > Object.keys(PERSONA_BY_ID).length ||
      new Set(raw.jokerStockIds).size !== raw.jokerStockIds.length ||
      raw.jokerStockIds.some(id => typeof id !== 'string' || !Object.hasOwn(PERSONA_BY_ID, id)) ||
      (raw.jokerPersonaId !== undefined && !raw.jokerStockIds.includes(raw.jokerPersonaId)))) throw new Error('Invalid Joker stock or starting Persona.')
  if (raw.jokerSkillIds !== undefined && (!raw.jokerPersonaId || !Array.isArray(raw.jokerSkillIds) ||
      raw.jokerSkillIds.length < 1 || raw.jokerSkillIds.length > 8 || new Set(raw.jokerSkillIds).size !== raw.jokerSkillIds.length ||
      raw.jokerSkillIds.some(id => typeof id !== 'string' || !Object.hasOwn(SKILLS,id)))) throw new Error('Invalid skill ids.')
  return { version: 1, team, loadouts, ...(raw.jokerSkillIds ? { jokerSkillIds: raw.jokerSkillIds as string[] } : {}), ...(raw.jokerStockIds ? { jokerStockIds: raw.jokerStockIds as string[] } : {}), ...(raw.jokerPersonaId ? { jokerPersonaId: raw.jokerPersonaId as string } : {}) }
}

export function encodeTeamCode(team: string[], loadouts: Record<string, EquipmentLoadout> = {}, jokerPersonaId?: string, jokerStockIds?: string[], jokerSkillIds?: string[]): string {
  return JSON.stringify(parseTeamCode(JSON.stringify({ version: 1, team, loadouts, jokerPersonaId, jokerStockIds, jokerSkillIds })))
}
