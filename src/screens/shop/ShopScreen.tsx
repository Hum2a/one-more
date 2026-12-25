import { useSession } from '../../ui/SessionProvider'
import { KeyHint } from '../../lib/useKeyboard'
import { Shop } from './Shop'

export function ShopScreen() {
  const { theme, wallet, wave, team, buy, sell, equip, unequip, goBack, shopReturn } = useSession()
  return (
    <main className="app shop-screen" data-theme={theme}>
      <header className="battle-head">
        <button type="button" className="ghost-btn" onClick={goBack}>← {shopReturn === 'battle' ? 'Results' : 'Menu'}<KeyHint>Esc</KeyHint></button>
        <div className="battle-title"><strong>ITEM SHOP</strong><span>¥{wallet.yen.toLocaleString()}</span></div>
      </header>
      <Shop wallet={wallet} wave={wave} team={team} onBuy={buy} onSell={sell} onEquip={equip} onUnequip={unequip} />
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
    </main>
  )
}
