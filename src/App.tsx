import { HomeScreen } from './screens/home/HomeScreen'
import { BattleScreen } from './screens/battle/BattleScreen'
import { PreviewScreen } from './screens/battle/PreviewScreen'
import { KeyboardProvider } from './lib/useKeyboard'
import { SessionProvider, useSession } from './ui/SessionProvider'

function AppShell() {
  const { screen } = useSession()
  if (screen === 'home') return <HomeScreen />
  if (screen === 'preview') return <PreviewScreen />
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
