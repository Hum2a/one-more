import { ShopScreen } from './screens/shop/ShopScreen'
import { HomeScreen } from './screens/home/HomeScreen'
import { BattleScreen } from './screens/battle/BattleScreen'
import { PreviewScreen } from './screens/battle/PreviewScreen'
import { SettingsScreen } from './screens/meta/SettingsScreen'
import { CodexScreen } from './screens/meta/CodexScreen'
import { BestiaryScreen } from './screens/meta/BestiaryScreen'
import { KeyboardProvider } from './lib/useKeyboard'
import { SceneManager, type Scene } from './ui/SceneManager'
import { SessionProvider, useSession } from './ui/SessionProvider'
import { CloudSyncProvider } from './ui/CloudSyncProvider'
import type { CloudSyncTransport } from './lib/cloudSyncClient'

function AppShell() {
  const { screen, battle } = useSession()
  const scene: Scene = screen === 'battle' && battle && (battle.phase === 'won' || battle.phase === 'lost' || battle.phase === 'escaped') ? 'results' : screen
  let content
  if (screen === 'home') content = <HomeScreen />
  else if (screen === 'preview') content = <PreviewScreen />
  else if (screen === 'shop') content = <ShopScreen />
  else if (screen === 'settings') content = <SettingsScreen />
  else if (screen === 'codex') content = <CodexScreen />
  else if (screen === 'bestiary') content = <BestiaryScreen />
  else content = <BattleScreen />
  return <SceneManager scene={scene}>{content}</SceneManager>
}

export default function App({ cloudSyncTransport }: { cloudSyncTransport?: CloudSyncTransport } = {}) {
  return (
    <SessionProvider>
      <CloudSyncProvider transport={cloudSyncTransport}>
        <KeyboardProvider>
          <AppShell />
        </KeyboardProvider>
      </CloudSyncProvider>
    </SessionProvider>
  )
}
