import { useState } from 'react'
import { ITEM_BY_ID, PARTY, type EquipSlot, type ItemCategory, type ItemDef } from '../../game/data'
import { compareGear, shopStock, type Wallet } from '../../engine'

const SLOTS: EquipSlot[] = ['melee', 'gun', 'armour', 'accessory']
type Tab = 'bag' | 'gear'

export function Shop({
  wallet, wave = 1, team, onBuy, onSell, onEquip, onUnequip,
}: {
  wallet: Wallet
  wave?: number
  team?: string[]
  onBuy: (itemId: string) => void
  onSell?: (itemId: string) => void
  onEquip?: (ownerId: string, itemId: string) => void
  onUnequip?: (ownerId: string, slot: EquipSlot) => void
}) {
  const [tab, setTab] = useState<Tab>('bag')
  const stock = shopStock(wave)
  const bag: ItemCategory[] = ['consumable', 'ammo']
  const visible = stock.filter((item) => (tab === 'bag' ? bag.includes(item.category) : !!item.slot))
  const owners = (team ?? PARTY.map((unit) => unit.id)).slice(0, 4)
  const [ownerId, setOwnerId] = useState(owners[0] ?? 'joker')
  const loadout = wallet.loadouts[ownerId] ?? {}
  return (
    <section className="shop" aria-label="Item shop">
      <h2>Item Shop <span className="hint">¥{wallet.yen.toLocaleString()}</span></h2>
      <div className="shop-tabs" role="tablist" aria-label="Shop section">
        <button type="button" role="tab" aria-selected={tab === 'bag'} className={tab === 'bag' ? 'selected' : ''} onClick={() => setTab('bag')}>Consumables</button>
        <button type="button" role="tab" aria-selected={tab === 'gear'} className={tab === 'gear' ? 'selected' : ''} onClick={() => setTab('gear')}>Equipment</button>
      </div>
      {tab === 'gear' && onEquip && (
        <div className="shop-owners" role="group" aria-label="Equip on">
          {owners.map((id) => (
            <button key={id} type="button" className={id === ownerId ? 'selected' : ''} aria-pressed={id === ownerId} onClick={() => setOwnerId(id)}>
              {PARTY.find((unit) => unit.id === id)?.name ?? id}
            </button>
          ))}
        </div>
      )}
      <div className="shop-grid">
        {visible.map((item) => {
          const have = wallet.items[item.id] ?? 0
          const equipped = item.slot ? loadout[item.slot] : undefined
          const deltas = item.slot ? compareGear(equipped, item.id) : []
          const canBuy = wallet.yen >= item.price && have < item.stackLimit
          return (
            <article key={item.id} className="shop-item-card">
              <button type="button" className="shop-item" disabled={!canBuy} onClick={() => onBuy(item.id)}>
                <strong>{item.name} ×{have}</strong>
                <span>{item.blurb}</span>
                <em>Buy ¥{item.price.toLocaleString()}</em>
                {deltas.length > 0 && (
                  <span className="shop-compare">{deltas.map((row) => `${row.delta > 0 ? '+' : ''}${row.delta} ${row.stat}`).join(' · ')}</span>
                )}
              </button>
              {onSell && have > 0 && (
                <button type="button" className="shop-side" onClick={() => onSell(item.id)}>Sell ¥{(item.sell ?? 0).toLocaleString()}</button>
              )}
              {onEquip && item.slot && have > 0 && (
                <button type="button" className="shop-side" onClick={() => onEquip(ownerId, item.id)}>Equip</button>
              )}
            </article>
          )
        })}
      </div>
      {tab === 'gear' && onUnequip && (
        <p className="hint-line">Worn: {SLOTS.map((slot) => {
          const id = loadout[slot]
          const item: ItemDef | undefined = id ? ITEM_BY_ID[id] : undefined
          return item ? (
            <button key={slot} type="button" className="shop-side" onClick={() => onUnequip(ownerId, slot)}>{item.name} ✕</button>
          ) : null
        })}</p>
      )}
    </section>
  )
}
