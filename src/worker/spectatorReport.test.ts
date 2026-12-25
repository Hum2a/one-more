import { describe, expect, it } from 'vitest'
import { SpectatorArchive, REPLAY_RETENTION_MS } from './spectatorArchive'
import { ReportService, type Report } from './reportService'
import { createHotseatMatch } from '../multiplayer/hotseat'
import { recordHotseatReplay } from '../multiplayer/replay'
import { DEFAULT_SPECTATOR_DELAY_MS } from '../multiplayer/spectator'
const cfg = { seed: 481289, p1Team: ['joker'], p2Team: ['fox'] }
const noBlocks = () => false

describe('spectators and replay privacy', () => {
  it('requires both consents, enforces fixed delay and removes live secrets', () => {
    const archive = new SpectatorArchive()
    archive.createLive('match', ['a', 'b'])
    archive.capture('match', createHotseatMatch(cfg), 0)
    archive.consent('a', 'match', true)
    expect(archive.watch('spectator', 'match', DEFAULT_SPECTATOR_DELAY_MS, noBlocks)).toBeNull()
    archive.consent('b', 'match', true)
    expect(archive.watch('spectator', 'match', DEFAULT_SPECTATOR_DELAY_MS - 1, noBlocks)).toBeNull()
    const frame = archive.watch('spectator', 'match', DEFAULT_SPECTATOR_DELAY_MS, noBlocks)
    expect(frame).not.toBeNull()
    expect(JSON.stringify(frame)).not.toMatch(/rngState|replaySeed|affinities|481289/)
    expect(archive.watch('spectator', 'match', DEFAULT_SPECTATOR_DELAY_MS, (a, b) => a === 'b' && b === 'spectator')).toBeNull()
    expect(() => archive.consent('spectator', 'match', true)).toThrow('unavailable')
  })
  it('archives verified terminal replays only once, delays link access and revokes', () => {
    const archive = new SpectatorArchive()
    archive.createLive('match', ['a', 'b'])
    archive.consent('a', 'match', true)
    archive.consent('b', 'match', true)
    expect(() => archive.archiveFinished('match', recordHotseatReplay(cfg, [{ type: 'ready' }], 0), 10)).toThrow('finished')
    const replay = recordHotseatReplay(cfg, [{ type: 'forfeit' }], 0)
    const link = archive.archiveFinished('match', replay, 10)!
    expect(archive.readReplay('spectator', link, 10, noBlocks)).toBeNull()
    expect(archive.readReplay('spectator', link, DEFAULT_SPECTATOR_DELAY_MS + 10, noBlocks)).toEqual(replay)
    expect(archive.readReplay('spectator', link, REPLAY_RETENTION_MS + 10, noBlocks)).toBeNull()
    expect(() => archive.archiveFinished('match', replay, 12)).toThrow('unavailable')
    archive.consent('a', 'match', false)
    expect(archive.readReplay('spectator', link, DEFAULT_SPECTATOR_DELAY_MS + 10, noBlocks)).toBeNull()
  })
})
describe('server-scoped moderation reports', () => {
  it('validates participants, deduplicates, and requires reviewer permission', async () => {
    let reports: Report[] = []
    const service = new ReportService({
      async transact(fn) { const next = structuredClone(reports); const result = fn(next); reports = next; return result },
    }, {
      async participants() { return ['a', 'b'] },
      async canReview(actor) { return actor === 'moderator' },
    })
    await expect(service.report('outsider', 'b', 'match', 'cheating', 'claim', 0)).rejects.toThrow('unavailable')
    const id = await service.report('a', 'b', 'match', 'cheating', 'claim', 0)
    expect(await service.report('a', 'b', 'match', 'cheating', 'same claim', 1)).toBe(id)
    await expect(service.reviewQueue('b')).rejects.toThrow('Forbidden')
    expect(await service.reviewQueue('moderator')).toHaveLength(1)
    await expect(service.resolve('a', id, 'dismissed')).rejects.toThrow('Forbidden')
    expect(await service.resolve('moderator', id, 'escalated')).toBe(true)
    expect(await service.resolve('moderator', id, 'dismissed')).toBe(false)
    expect(await service.reviewQueue('moderator')).toHaveLength(0)
    await service.deleteAccount('b')
    expect(reports).toHaveLength(0)
  })
})
