import { HomeScreen } from './screens/home/HomeScreen'
import { BattleScreen } from './screens/battle/BattleScreen'
import { PreviewScreen } from './screens/battle/PreviewScreen'
import { SettingsScreen } from './screens/meta/SettingsScreen'
import { CodexScreen } from './screens/meta/CodexScreen'
import { BestiaryScreen } from './screens/meta/BestiaryScreen'
import { HotseatScreen } from './screens/hotseat/HotseatScreen'
import { KeyboardProvider } from './lib/useKeyboard'
import { SessionProvider, useSession } from './ui/SessionProvider'
import type { SpectatorBrowserAdapter } from './multiplayer/spectatorClient'

export interface SpectatorIntegration { spectator?: SpectatorBrowserAdapter; liveMatchId?: string }
function AppShell({ spectator, liveMatchId }: SpectatorIntegration) {
  const { screen, setScreen } = useSession()
  if (screen === 'home') return <HomeScreen spectator={spectator} liveMatchId={liveMatchId} />
  if (screen === 'preview') return <PreviewScreen />
  if (screen === 'settings') return <SettingsScreen />
  if (screen === 'codex') return <CodexScreen />
  if (screen === 'bestiary') return <BestiaryScreen />
  if (screen === 'hotseat') return <HotseatScreen onExit={() => setScreen('home')} />
  return <BattleScreen />
}

export default function App({ spectator, liveMatchId }: SpectatorIntegration = {}) {
  return (
    <SessionProvider>
      <KeyboardProvider>
        <AppShell spectator={spectator} liveMatchId={liveMatchId} />
      </KeyboardProvider>
    </SessionProvider>
  )
}
