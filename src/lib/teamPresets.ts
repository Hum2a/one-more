import { equipItem, unequipItem, type Wallet } from '../engine'
import { type EquipSlot } from '../game/data'
import { parseTeamCode, type TeamCode } from './teamCode'

export interface TeamPreset { name: string; code: TeamCode }
export const MAX_TEAM_PRESETS = 5
const SLOTS: EquipSlot[] = ['melee', 'gun', 'armour', 'accessory']

export function normalizeTeamPresets(value: unknown): TeamPreset[] {
  if (!Array.isArray(value)) return []
  const presets: TeamPreset[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') continue
    const raw = entry as Record<string, unknown>
    if (typeof raw.name !== 'string') continue
    const name = raw.name.trim().slice(0, 32)
    if (!name || presets.some((preset) => preset.name === name)) continue
    try {
      presets.push({ name, code: parseTeamCode(JSON.stringify(raw.code)) })
    } catch { continue }
    if (presets.length === MAX_TEAM_PRESETS) break
  }
  return presets
}

/** Apply a shared equipment plan only when every listed item is owned. */
export function applyTeamEquipment(wallet: Wallet, code: TeamCode): Wallet {
  let next = structuredClone(wallet)
  for (const ownerId of Object.keys(next.loadouts)) {
    for (const slot of SLOTS) next = unequipItem(next, ownerId, slot)
  }
  for (const ownerId of code.team) {
    for (const slot of SLOTS) {
      const itemId = code.loadouts[ownerId]?.[slot]
      if (!itemId) continue
      if ((next.items[itemId] ?? 0) < 1) throw new Error(`Equipment ${itemId} is not owned.`)
      next = equipItem(next, ownerId, itemId)
    }
  }
  return next
}
