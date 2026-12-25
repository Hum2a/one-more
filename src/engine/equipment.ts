import { ITEM_BY_ID, type EquipSlot, type ItemDef, type Stats } from '../game/data'
import type { Combatant, EquipmentLoadout } from './types'

const SLOTS: EquipSlot[] = ['melee', 'gun', 'armour', 'accessory']

export function itemOf(id: string | undefined): ItemDef | undefined {
  return id ? ITEM_BY_ID[id] : undefined
}

export function equippedItems(loadout: EquipmentLoadout | undefined): ItemDef[] {
  if (!loadout) return []
  return SLOTS.map((slot) => itemOf(loadout[slot])).filter((item): item is ItemDef => !!item)
}

export function applyLoadout(unit: Combatant, loadout: EquipmentLoadout | undefined): Combatant {
  if (!loadout) return unit
  const gear = equippedItems(loadout)
  const stats: Stats = { ...unit.stats }
  let maxHp = unit.maxHp
  let maxSp = unit.maxSp
  let maxAmmo = unit.maxAmmo
  let gunPower = unit.gunPower
  const passives = [...unit.passives]
  for (const item of gear) {
    if (item.stats) {
      for (const key of ['st', 'ma', 'en', 'ag', 'lu'] as const) {
        stats[key] = Math.max(1, stats[key] + (item.stats[key] ?? 0))
      }
    }
    if (item.hp) maxHp += item.hp
    if (item.sp) maxSp += item.sp
    if (item.ammo) maxAmmo += item.ammo
    if (item.gunPower) gunPower += item.gunPower
    for (const passive of item.passives ?? []) {
      if (!passives.includes(passive)) passives.push(passive)
    }
  }
  const hpRatio = unit.maxHp > 0 ? unit.hp / unit.maxHp : 1
  const spRatio = unit.maxSp > 0 ? unit.sp / unit.maxSp : 1
  unit.stats = stats
  unit.maxHp = Math.max(1, maxHp)
  unit.hp = Math.max(1, Math.min(unit.maxHp, Math.round(unit.maxHp * hpRatio)))
  unit.maxSp = Math.max(0, maxSp)
  unit.sp = Math.max(0, Math.min(unit.maxSp, Math.round(unit.maxSp * spRatio)))
  unit.maxAmmo = Math.max(0, maxAmmo)
  unit.ammo = Math.min(unit.maxAmmo, unit.maxAmmo)
  unit.gunPower = gunPower
  unit.passives = passives
  unit.loadout = { ...loadout }
  return unit
}

export function compareGear(currentId: string | undefined, candidateId: string): { stat: keyof Stats | 'hp' | 'sp' | 'ammo' | 'gunPower'; delta: number }[] {
  const current = itemOf(currentId)
  const next = itemOf(candidateId)
  if (!next) return []
  const keys: (keyof Stats)[] = ['st', 'ma', 'en', 'ag', 'lu']
  const rows: { stat: keyof Stats | 'hp' | 'sp' | 'ammo' | 'gunPower'; delta: number }[] = []
  for (const key of keys) {
    const delta = (next.stats?.[key] ?? 0) - (current?.stats?.[key] ?? 0)
    if (delta) rows.push({ stat: key, delta })
  }
  for (const extra of ['hp', 'sp', 'ammo', 'gunPower'] as const) {
    const delta = (next[extra] ?? 0) - (current?.[extra] ?? 0)
    if (delta) rows.push({ stat: extra, delta })
  }
  return rows
}
