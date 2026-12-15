import { ITEMS } from '../../game/data'
import type { Wallet } from '../../engine'

export function Shop({ wallet, onBuy }: { wallet: Wallet; onBuy: (itemId: string) => void }) {
  return (
    <section className="shop" aria-label="Item shop">
      <h2>Item Shop <span className="hint">¥{wallet.yen.toLocaleString()}</span></h2>
      <div className="shop-grid">
        {ITEMS.map((item) => (
          <button key={item.id} type="button" className="shop-item" disabled={wallet.yen < item.price} onClick={() => onBuy(item.id)}>
            <strong>{item.name} ×{wallet.items[item.id] ?? 0}</strong>
            <span>{item.blurb}</span>
            <em>¥{item.price.toLocaleString()}</em>
          </button>
        ))}
      </div>
    </section>
  )
}
