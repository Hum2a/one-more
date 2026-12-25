import { lazy, Suspense } from 'react'
import { isFlagOn } from './lib/flags'
import type { RankedClient } from './multiplayer/rankedClient'
import type { PlayerLobbyTransport } from './multiplayer/lobbyUiClient'
import type { MatchSocket } from './multiplayer/browserMatchDriver'
import type { RaidController } from './raid/contracts'
import { ChallengeScreen } from './screens/meta/ChallengeScreen'
import { MementosScreen } from './screens/meta/MementosScreen'
import { PalaceScreen } from './screens/meta/PalaceScreen'
import { ProfileScreen, AchievementNotices } from './screens/meta/ProfileScreen'
import { ShopScreen } from './screens/shop/ShopScreen'
import { HomeScreen } from './screens/home/HomeScreen'
import { BattleScreen } from './screens/battle/BattleScreen'
import { PreviewScreen } from './screens/battle/PreviewScreen'
import { SettingsScreen } from './screens/meta/SettingsScreen'
import { CodexScreen } from './screens/meta/CodexScreen'
import { BestiaryScreen } from './screens/meta/BestiaryScreen'
import { CompendiumScreen } from './screens/meta/CompendiumScreen'
import { HotseatScreen } from './screens/hotseat/HotseatScreen'
import { KeyboardProvider } from './lib/useKeyboard'
import { SceneManager, type Scene } from './ui/SceneManager'
import { SessionProvider, useSession } from './ui/SessionProvider'
import { CloudSyncProvider } from './ui/CloudSyncProvider'
import type { CloudSyncTransport } from './lib/cloudSyncClient'
import type { SpectatorBrowserAdapter } from './multiplayer/spectatorClient'

const PlayerLobbyPanel = lazy(() => import('./screens/multiplayer/PlayerLobbyPanel').then(m => ({ default: m.PlayerLobbyPanel })))
const OnlineMatchScreen = lazy(() => import('./screens/online/OnlineMatchScreen').then(m => ({ default: m.OnlineMatchScreen })))
const RaidBoard = lazy(() => import('./raid/RaidBoard').then(m => ({ default: m.RaidBoard })))
export interface SpectatorIntegration {
  spectator?: SpectatorBrowserAdapter
  liveMatchId?: string
  rankedClient?: RankedClient
  lobbyTransport?: PlayerLobbyTransport
  createSocket?: () => MatchSocket
  onRematch?: () => void | Promise<void>
  raidController?: RaidController
  cloudSyncTransport?: CloudSyncTransport
}
function AppContent({ spectator, liveMatchId, rankedClient, lobbyTransport, createSocket, onRematch, raidController }: SpectatorIntegration) {
  const { screen, setScreen } = useSession()
  const enabled = isFlagOn('multiplayer')
  const exit = () => setScreen('home')
  if (screen === 'home') return <HomeScreen spectator={spectator} liveMatchId={liveMatchId} hasLobby={enabled && !!lobbyTransport} hasOnline={enabled && !!createSocket} hasRaid={enabled && !!raidController} />
  if (screen === 'preview') return <PreviewScreen />
  if (screen === 'shop') return <ShopScreen />
  if (screen === 'settings') return <SettingsScreen />
  if (screen === 'codex') return <CodexScreen />
  if (screen === 'challenge')return <ChallengeScreen />
  if (screen === 'mementos')return <MementosScreen />
  if (screen === 'palace') return <PalaceScreen />
  if (screen === 'profile') return <ProfileScreen rankedClient={enabled ? rankedClient : undefined} />
  if (screen === 'bestiary') return <BestiaryScreen />
  if (screen === 'compendium') return <CompendiumScreen />
  if (screen === 'hotseat') return enabled ? <HotseatScreen onExit={exit} /> : <HomeScreen />
  if (screen === 'lobby' || screen === 'online' || screen === 'raid') return <Suspense fallback={<p role="status">Loading online screen…</p>}>
    {enabled && screen === 'online' && createSocket ? <OnlineMatchScreen createSocket={createSocket} onExit={exit} onRematch={onRematch} enabled /> :
      <><button type="button" className="ghost-btn" onClick={exit}>← Menu</button>{enabled && screen === 'lobby' && lobbyTransport ? <PlayerLobbyPanel transport={lobbyTransport} /> : enabled && screen === 'raid' && raidController ? <RaidBoard controller={raidController} /> : <p>Online play is unavailable.</p>}</>}
  </Suspense>
  return <BattleScreen />
}

function AppShell(integration: SpectatorIntegration) {
  const { screen, battle } = useSession()
  const scene: Scene = screen === 'battle' && battle && ['won', 'lost', 'escaped'].includes(battle.phase) ? 'results' : screen
  return <SceneManager scene={scene}><AppContent {...integration} /></SceneManager>
}

export default function App(integration: SpectatorIntegration = {}) {
  return (
    <SessionProvider>
      <CloudSyncProvider transport={integration.cloudSyncTransport}>
      <KeyboardProvider>
        <AppShell {...integration} />
        <AchievementNotices />
      </KeyboardProvider>
      </CloudSyncProvider>
    </SessionProvider>
  )
}
