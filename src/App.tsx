import { ChallengeScreen } from './screens/meta/ChallengeScreen'
import { MementosScreen } from './screens/meta/MementosScreen'
import { PalaceScreen } from './screens/meta/PalaceScreen'
import { ProfileScreen, AchievementNotices } from './screens/meta/ProfileScreen'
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
  if (screen === 'challenge')return <ChallengeScreen />
  if (screen === 'mementos')return <MementosScreen />
  if (screen === 'palace') return <PalaceScreen />
  if (screen === 'profile') return <ProfileScreen />
  if (screen === 'bestiary') return <BestiaryScreen />
  if (screen === 'compendium') return <CompendiumScreen />
  return <BattleScreen />
}

export default function App() {
  return (
    <SessionProvider>
      <KeyboardProvider>
        <AppShell />
        <AchievementNotices />
      </KeyboardProvider>
    </SessionProvider>
  )
}
