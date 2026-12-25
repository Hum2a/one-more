import { ITEM_BY_ID, PARTY_BY_ID, PERSONA_BY_ID, type EquipSlot } from '../game/data'
import type { EquipmentLoadout } from '../engine/types'

export interface TeamCode {
  version: 1
  team: string[]
  loadouts: Record<string, EquipmentLoadout>
  jokerPersonaId?: string
}

const SLOTS: EquipSlot[] = ['melee', 'gun', 'armour', 'accessory']

/** A portable plan containing ids only; inventory and earned progress never travel with it. */
export function parseTeamCode(text: string): TeamCode {
  let parsed: unknown
  try { parsed = JSON.parse(text.trim()) } catch { throw new Error('Team code is not valid JSON.') }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Team code must be an object.')
  const raw = parsed as Record<string, unknown>
  if (raw.version !== 1) throw new Error('Unsupported team code version.')
  if (!Array.isArray(raw.team) || raw.team.length !== 4 ||
      raw.team.some((id) => typeof id !== 'string' || !Object.hasOwn(PARTY_BY_ID, id)) ||
      new Set(raw.team).size !== 4) throw new Error('Choose four distinct roster members.')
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
  return { version: 1, team, loadouts, ...(raw.jokerPersonaId ? { jokerPersonaId: raw.jokerPersonaId as string } : {}) }
}

export function encodeTeamCode(team: string[], loadouts: Record<string, EquipmentLoadout> = {}, jokerPersonaId?: string): string {
  return JSON.stringify(parseTeamCode(JSON.stringify({ version: 1, team, loadouts, jokerPersonaId })))
}
