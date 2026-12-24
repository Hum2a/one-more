import { CONSUMABLES, EQUIPMENT, ITEM_BY_ID, ITEMS, type EquipSlot } from '../game/data'
import type { EquipmentLoadout } from './types'

export interface Wallet {
  yen: number
  items: Record<string, number>
  loadouts: Record<string, EquipmentLoadout>
}

export function emptyLoadout(): EquipmentLoadout {
  return {}
}

export function defaultWallet(): Wallet {
  return {
    yen: 2500,
    items: Object.fromEntries(ITEMS.map((item) => [item.id, item.stock])),
    loadouts: {},
  }
}

function clampCount(value: unknown, limit: number): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined
  return Math.max(0, Math.min(limit, Math.floor(value)))
}

export function normalizeWallet(value: unknown): Wallet {
  const fallback = defaultWallet()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<Wallet> & { items?: Record<string, unknown>; loadouts?: Record<string, unknown> }
  const items = { ...fallback.items }
  if (raw.items && typeof raw.items === 'object') {
    for (const item of ITEMS) {
      const count = clampCount(raw.items[item.id], item.stackLimit)
      if (count != null) items[item.id] = count
    }
  }
  const loadouts: Record<string, EquipmentLoadout> = {}
  if (raw.loadouts && typeof raw.loadouts === 'object') {
    for (const [owner, entry] of Object.entries(raw.loadouts)) {
      if (!entry || typeof entry !== 'object') continue
      const next: EquipmentLoadout = {}
      for (const slot of ['melee', 'gun', 'armour', 'accessory'] as EquipSlot[]) {
        const id = (entry as Record<string, unknown>)[slot]
        if (typeof id === 'string' && ITEM_BY_ID[id]?.slot === slot) next[slot] = id
      }
      loadouts[owner] = next
    }
  }
  return {
    yen: typeof raw.yen === 'number' && Number.isFinite(raw.yen) ? Math.max(0, Math.floor(raw.yen)) : fallback.yen,
    items,
    loadouts,
  }
}

export function buyItem(wallet: Wallet, itemId: string, wave = 1): Wallet {
  const item = ITEM_BY_ID[itemId]
  if (!item || wallet.yen < item.price) return wallet
  if ((item.unlockWave ?? 1) > wave) return wallet
  const have = wallet.items[itemId] ?? 0
  if (have >= item.stackLimit) return wallet
  return { ...wallet, yen: wallet.yen - item.price, items: { ...wallet.items, [itemId]: have + 1 } }
}

export function sellItem(wallet: Wallet, itemId: string): Wallet {
  const item = ITEM_BY_ID[itemId]
  const have = wallet.items[itemId] ?? 0
  if (!item || have <= 0) return wallet
  const price = item.sell ?? Math.round(item.price * 0.4)
  return { ...wallet, yen: wallet.yen + price, items: { ...wallet.items, [itemId]: have - 1 } }
}

export function equipItem(wallet: Wallet, ownerId: string, itemId: string): Wallet {
  const item = ITEM_BY_ID[itemId]
  if (!item?.slot || (wallet.items[itemId] ?? 0) <= 0) return wallet
  const current = { ...wallet.loadouts[ownerId] }
  const previousId = current[item.slot]
  const items = { ...wallet.items, [itemId]: wallet.items[itemId] - 1 }
  if (previousId) items[previousId] = (items[previousId] ?? 0) + 1
  current[item.slot] = itemId
  return { ...wallet, items, loadouts: { ...wallet.loadouts, [ownerId]: current } }
}

export function unequipItem(wallet: Wallet, ownerId: string, slot: EquipSlot): Wallet {
  const current = { ...wallet.loadouts[ownerId] }
  const previousId = current[slot]
  if (!previousId) return wallet
  delete current[slot]
  return {
    ...wallet,
    items: { ...wallet.items, [previousId]: (wallet.items[previousId] ?? 0) + 1 },
    loadouts: { ...wallet.loadouts, [ownerId]: current },
  }
}

export function shopStock(wave: number) {
  return ITEMS.filter((item) => (item.unlockWave ?? 1) <= Math.max(1, wave))
}

export { CONSUMABLES, EQUIPMENT }
