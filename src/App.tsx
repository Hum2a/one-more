import { HomeScreen } from './screens/home/HomeScreen'
import { BattleScreen } from './screens/battle/BattleScreen'
import { PreviewScreen } from './screens/battle/PreviewScreen'
import { SettingsScreen } from './screens/meta/SettingsScreen'
import { CodexScreen } from './screens/meta/CodexScreen'
import { BestiaryScreen } from './screens/meta/BestiaryScreen'
import { KeyboardProvider } from './lib/useKeyboard'
import { SessionProvider, useSession } from './ui/SessionProvider'
import { CloudSyncProvider } from './ui/CloudSyncProvider'
import type { CloudSyncTransport } from './lib/cloudSyncClient'

function AppShell() {
  const { screen } = useSession()
  if (screen === 'home') return <HomeScreen />
  if (screen === 'preview') return <PreviewScreen />
  if (screen === 'settings') return <SettingsScreen />
  if (screen === 'codex') return <CodexScreen />
  if (screen === 'bestiary') return <BestiaryScreen />
  return <BattleScreen />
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
