import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { createHotseatMatch } from '../multiplayer/hotseat'
import { recordHotseatReplay } from '../multiplayer/replay'
import { decodeFinishedList, decodeFinishedReplay, decodeSpectatorFrame, DEFAULT_SPECTATOR_DELAY_MS } from '../multiplayer/spectatorClient'
import { SpectatorBoard, SpectatorBrowser } from '../screens/replays/SpectatorBrowser'
import { SpectatorArchive, REPLAY_RETENTION_MS } from '../worker/spectatorArchive'
import { bindSpectatorArchive } from '../worker/spectatorAccess'

const cfg = { seed: 82719, p1Team: ['joker'], p2Team: ['fox'] }
function fixture() {
  const archive = new SpectatorArchive()
  let now = 0
  let actor: string | null = 'viewer'
  let block = false
  const blocked = (a: string, b: string) => block && a === 'player-a' && b === 'viewer'
  const adapter = bindSpectatorArchive(archive, async () => actor ? { accountId: actor } : null, blocked, () => now)
  return { archive, adapter, setNow: (value: number) => { now = value }, setActor: (value: string | null) => { actor = value }, setBlock: (value: boolean) => { block = value } }
}
describe('injected spectator viewer and finished replay library', () => {
  it('does not expose a frame before both consents and fixed delay; blocked/revoked/unauthenticated cleared', async () => {
    const f = fixture(), signal = new AbortController().signal
    f.archive.createLive('match', ['player-a', 'player-b'])
    f.archive.capture('match', createHotseatMatch(cfg), 0)
    f.archive.consent('player-a', 'match', true)
    f.setNow(DEFAULT_SPECTATOR_DELAY_MS)
    expect(await f.adapter.watch('match', signal)).toBeNull()
    f.archive.consent('player-b', 'match', true)
    f.setNow(DEFAULT_SPECTATOR_DELAY_MS - 1)
    expect(await f.adapter.watch('match', signal)).toBeNull()
    f.setNow(DEFAULT_SPECTATOR_DELAY_MS)
    const frame = decodeSpectatorFrame(await f.adapter.watch('match', signal))
    expect(frame).not.toBeNull()
    if (!frame) throw new Error('missing frame')
    expect(JSON.stringify(frame)).not.toMatch(/82719|seed|rngState|affinities|player-a|player-b/)
    const html = renderToStaticMarkup(<SpectatorBoard frame={frame} />)
    expect(html).toContain('Delayed spectator board')
    expect(html).toContain('HP')
    expect(html).not.toMatch(/82719|seed|rngState|affinities|player-a|player-b/)
    f.setBlock(true)
    expect(await f.adapter.watch('match', signal)).toBeNull()
    f.setBlock(false)
    f.archive.consent('player-a', 'match', false)
    expect(await f.adapter.watch('match', signal)).toBeNull()
    f.setActor(null)
    expect(await f.adapter.watch('match', signal)).toBeNull()
  })
  it('lists only delayed verified finished replays, rechecks block/expiry/revocation and never returns identities', async () => {
    const f = fixture(), signal = new AbortController().signal
    f.archive.createLive('match', ['player-a', 'player-b'])
    f.archive.consent('player-a', 'match', true)
    f.archive.consent('player-b', 'match', true)
    const replay = recordHotseatReplay(cfg, [{ type: 'forfeit' }], 0)
    const shareId = f.archive.archiveFinished('match', replay, 1)!
    f.setNow(DEFAULT_SPECTATOR_DELAY_MS)
    expect(await f.adapter.listFinished(signal)).toEqual([])
    expect(await f.adapter.readReplay(shareId, signal)).toBeNull()
    f.setNow(DEFAULT_SPECTATOR_DELAY_MS + 1)
    const list = decodeFinishedList(await f.adapter.listFinished(signal))
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ shareId, finishedAtMs: 1, expiresAtMs: REPLAY_RETENTION_MS + 1, actions: 1 })
    expect(JSON.stringify(list)).not.toMatch(/player-a|player-b|"match"|seed|affinities/)
    expect(decodeFinishedReplay(await f.adapter.readReplay(shareId, signal))).toEqual(replay)
    f.setBlock(true)
    expect(await f.adapter.listFinished(signal)).toEqual([])
    expect(await f.adapter.readReplay(shareId, signal)).toBeNull()
    f.setBlock(false)
    f.setNow(REPLAY_RETENTION_MS + 1)
    expect(await f.adapter.listFinished(signal)).toEqual([])
    f.setNow(DEFAULT_SPECTATOR_DELAY_MS + 1)
    f.archive.consent('player-b', 'match', false)
    expect(await f.adapter.readReplay(shareId, signal)).toBeNull()
    expect(await f.adapter.listFinished(signal)).toEqual([])
  })
  it('rejects unsafe payloads, tampered replay, aborted and revoked service identities', async () => {
    const f = fixture(), abort = new AbortController()
    expect(decodeSpectatorFrame({ recordedAtMs: 0, stateVersion: 1, round: 1, activePlayer: 'p1', winner: null, units: { p1: [], p2: [] }, rngState: 123 })).toBeNull()
    expect(decodeSpectatorFrame({ recordedAtMs: 0, stateVersion: 1, round: 1, activePlayer: 'p1', winner: null, units: { p1: [{ uid: 'a', name: 'A', hp: 10, maxHp: 10, down: false, affinities: {} }], p2: [] } })).toBeNull()
    expect(decodeFinishedList([{ shareId: 'x', finishedAtMs: 1, expiresAtMs: 10, winner: 'p1', actions: 1, accountId: 'private' }])).toEqual([])
    expect(decodeFinishedReplay({ ...recordHotseatReplay(cfg, [{ type: 'forfeit' }], 0), finalHash: '00000000' })).toBeNull()
    abort.abort()
    expect(await f.adapter.watch('match', abort.signal)).toBeNull()
    expect(await f.adapter.listFinished(abort.signal)).toEqual([])
    const html = renderToStaticMarkup(<SpectatorBrowser adapter={f.adapter} liveMatchId="match" />)
    expect(html).toContain('Spectate')
    expect(html).not.toContain('Replay board')
  })
})
