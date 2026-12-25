/** Test-only entry imported by e2e/fixtures/spectator.html in Vite dev server.
 * NOT imported by App or shipped as a default route. Synthetic accounts only. */
import { createRoot } from 'react-dom/client'
import { SpectatorBrowser } from '../screens/replays/SpectatorBrowser'
import { SpectatorArchive } from '../worker/spectatorArchive'
import { bindSpectatorArchive } from '../worker/spectatorAccess'
import { createHotseatMatch } from '../multiplayer/hotseat'
import { recordHotseatReplay } from '../multiplayer/replay'
import { DEFAULT_SPECTATOR_DELAY_MS } from '../multiplayer/spectator'
const archive = new SpectatorArchive()
const config = { seed: 42, p1Team: ['joker'], p2Team: ['fox'] }
const past = Date.now() - DEFAULT_SPECTATOR_DELAY_MS - 100
archive.createLive('fixture-live', ['fixture-a', 'fixture-b'])
archive.capture('fixture-live', createHotseatMatch(config), past)
archive.consent('fixture-a', 'fixture-live', true)
archive.consent('fixture-b', 'fixture-live', true)
archive.createLive('fixture-complete', ['fixture-a', 'fixture-b'])
archive.consent('fixture-a', 'fixture-complete', true)
archive.consent('fixture-b', 'fixture-complete', true)
archive.archiveFinished('fixture-complete', recordHotseatReplay(config, [{ type: 'forfeit' }], past), past)
const adapter = bindSpectatorArchive(archive, async () => ({ accountId: 'fixture-viewer' }), () => false)
Object.defineProperty(window, '__spectatorFixtureRevoke', { value: (matchId: string) => archive.consent('fixture-a', matchId, false) })
createRoot(document.getElementById('root')!).render(<SpectatorBrowser adapter={adapter} liveMatchId="fixture-live" />)
