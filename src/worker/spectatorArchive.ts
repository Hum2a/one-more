/** Read-only, delayed spectator/replay library domain (#111).
 * Trusted match host supplies participant IDs and authoritative state. Access
 * checks run on every read; no account IDs or live RNG in spectator payloads.
 */
import { captureSpectatorFrame, selectSpectatorFrame, DEFAULT_SPECTATOR_DELAY_MS, type TimestampedFrame } from '../multiplayer/spectator'
import { verifyReplay, type ReplayRecord } from '../multiplayer/replay'
import type { HotseatState } from '../multiplayer/hotseat'
const MAX_FRAMES = 512
export const REPLAY_RETENTION_MS = 7 * 24 * 60 * 60_000
const MAX_ARCHIVES = 500
interface MatchPrivacy { participants: [string, string]; consent: [boolean, boolean] }
interface LiveMatch extends MatchPrivacy { matchId: string; frames: TimestampedFrame[] }
interface StoredReplay extends MatchPrivacy { matchId: string; shareId: string; finishedAtMs: number; replay: ReplayRecord }
export interface FinishedReplaySummary {
  shareId: string
  finishedAtMs: number
  expiresAtMs: number
  winner: ReplayRecord['winner']
  actions: number
}
export interface SpectatorState { live: LiveMatch[]; archived: StoredReplay[] }
type BlockCheck = (a: string, b: string) => boolean
function allowed(match: MatchPrivacy, actor: string, blocked: BlockCheck): boolean {
  return match.consent.every(Boolean) && match.participants.every((id) => !blocked(actor, id) && !blocked(id, actor))
}
export class SpectatorArchive {
  private readonly data: SpectatorState
  constructor(data: SpectatorState = { live: [], archived: [] }) { this.data = structuredClone(data) }
  serialize(): SpectatorState { return structuredClone(this.data) }

  createLive(matchId: string, participants: [string, string]): void {
    if (this.data.live.some((m) => m.matchId === matchId) || participants[0] === participants[1] || this.data.live.length >= MAX_ARCHIVES) throw new Error('Match unavailable')
    this.data.live.push({ matchId, participants: [...participants], consent: [false, false], frames: [] })
  }
  consent(actor: string, matchId: string, value: boolean): void {
    const match = this.data.live.find((m) => m.matchId === matchId) ?? this.data.archived.find((m) => m.matchId === matchId)
    const index = match?.participants.indexOf(actor) ?? -1
    if (!match || index === -1) throw new Error('Match unavailable')
    match.consent[index] = value
    if (!value) this.data.archived = this.data.archived.filter((m) => m.matchId !== matchId)
  }
  /** Trusted host only, with monotonic server clock, never viewer input. */
  capture(matchId: string, state: HotseatState, nowMs: number): void {
    const match = this.data.live.find((m) => m.matchId === matchId)
    if (!match || !Number.isFinite(nowMs)) throw new Error('Match unavailable')
    const last = match.frames.at(-1)
    if (last && (last.recordedAtMs > nowMs || last.stateVersion >= state.stateVersion)) return
    match.frames.push(captureSpectatorFrame(state, nowMs))
    match.frames = match.frames.slice(-MAX_FRAMES)
  }
  watch(actor: string, matchId: string, nowMs: number, blocked: BlockCheck): TimestampedFrame | null {
    const match = this.data.live.find((m) => m.matchId === matchId)
    if (!match || !allowed(match, actor, blocked)) return null
    return structuredClone(selectSpectatorFrame(match.frames, nowMs, DEFAULT_SPECTATOR_DELAY_MS))
  }
  /** Accept only server-authored finished replays; verify against the engine.
   * This is not a public upload API and does not replace server result proof. */
  archiveFinished(matchId: string, replay: ReplayRecord, nowMs: number): string | null {
    const match = this.data.live.find((m) => m.matchId === matchId)
    if (!match) throw new Error('Match unavailable')
    const verified = verifyReplay(replay)
    if (!verified.ok || verified.finalState.winner === null || replay.winner !== verified.finalState.winner || replay.reason !== verified.finalState.reason) throw new Error('Replay does not verify as finished')
    this.data.live = this.data.live.filter((m) => m.matchId !== matchId)
    if (!match.consent.every(Boolean)) return null
    this.prune(nowMs)
    const shareId = crypto.randomUUID()
    this.data.archived.push({ matchId, shareId, participants: [...match.participants], consent: [...match.consent], finishedAtMs: nowMs, replay: structuredClone(replay) })
    this.data.archived = this.data.archived.slice(-MAX_ARCHIVES)
    return shareId
  }
  /** List only currently visible, delayed, consented finished replay metadata.
   * No participant identities, handles or raw match IDs leave the server. */
  listFinished(actor: string, nowMs: number, blocked: BlockCheck): FinishedReplaySummary[] {
    return this.data.archived.filter((r) => r.finishedAtMs + DEFAULT_SPECTATOR_DELAY_MS <= nowMs &&
      r.finishedAtMs + REPLAY_RETENTION_MS > nowMs && allowed(r, actor, blocked))
      .sort((a, b) => b.finishedAtMs - a.finishedAtMs).slice(0, 100)
      .map((r) => ({ shareId: r.shareId, finishedAtMs: r.finishedAtMs, expiresAtMs: r.finishedAtMs + REPLAY_RETENTION_MS,
        winner: r.replay.winner, actions: r.replay.actions.length }))
  }
  readReplay(actor: string, shareId: string, nowMs: number, blocked: BlockCheck): ReplayRecord | null {
    const entry = this.data.archived.find((r) => r.shareId === shareId && r.finishedAtMs + DEFAULT_SPECTATOR_DELAY_MS <= nowMs && r.finishedAtMs + REPLAY_RETENTION_MS > nowMs)
    return entry && allowed(entry, actor, blocked) ? structuredClone(entry.replay) : null
  }
  prune(nowMs: number): void {
    this.data.archived = this.data.archived.filter((r) => r.finishedAtMs + REPLAY_RETENTION_MS > nowMs)
  }
  deleteAccount(actor: string): void {
    this.data.live = this.data.live.filter((m) => !m.participants.includes(actor))
    this.data.archived = this.data.archived.filter((m) => !m.participants.includes(actor))
  }
}
