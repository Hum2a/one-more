import { ITEMS } from '../game/data'

export interface Wallet { yen: number; items: Record<string, number> }

export function defaultWallet(): Wallet {
  return { yen: 2500, items: Object.fromEntries(ITEMS.map((item) => [item.id, item.stock])) }
}

export function normalizeWallet(value: unknown): Wallet {
  const fallback = defaultWallet()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<Wallet>
  const items = { ...fallback.items }
  if (raw.items && typeof raw.items === 'object') {
    for (const item of ITEMS) {
      const count = (raw.items as Record<string, unknown>)[item.id]
      if (typeof count === 'number' && Number.isFinite(count)) items[item.id] = Math.max(0, Math.floor(count))
    }
  }
  return { yen: typeof raw.yen === 'number' && Number.isFinite(raw.yen) ? Math.max(0, Math.floor(raw.yen)) : fallback.yen, items }
}

export function buyItem(wallet: Wallet, itemId: string): Wallet {
  const item = ITEMS.find((entry) => entry.id === itemId)
  if (!item || wallet.yen < item.price) return wallet
  return { yen: wallet.yen - item.price, items: { ...wallet.items, [itemId]: (wallet.items[itemId] ?? 0) + 1 } }
}
