import { PalaceScreen } from './screens/meta/PalaceScreen'
import { HomeScreen } from './screens/home/HomeScreen'
import { BattleScreen } from './screens/battle/BattleScreen'
import { PreviewScreen } from './screens/battle/PreviewScreen'
import { SettingsScreen } from './screens/meta/SettingsScreen'
import { CodexScreen } from './screens/meta/CodexScreen'
import { BestiaryScreen } from './screens/meta/BestiaryScreen'
import { CompendiumScreen } from './screens/meta/CompendiumScreen'
import { KeyboardProvider } from './lib/useKeyboard'
import { SessionProvider, useSession } from './ui/SessionProvider'

function AppShell() {
  const { screen } = useSession()
  if (screen === 'home') return <HomeScreen />
  if (screen === 'preview') return <PreviewScreen />
  if (screen === 'settings') return <SettingsScreen />
  if (screen === 'codex') return <CodexScreen />
  if (screen === 'palace') return <PalaceScreen />
  if (screen === 'bestiary') return <BestiaryScreen />
  if (screen === 'compendium') return <CompendiumScreen />
  return <BattleScreen />
}

export default function App() {
  return (
    <SessionProvider>
      <KeyboardProvider>
        <AppShell />
      </KeyboardProvider>
    </SessionProvider>
  )
}
