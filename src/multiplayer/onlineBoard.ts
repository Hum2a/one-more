import type { RedactedSnapshot } from '../protocol'
import type { PlayerId } from './hotseat'

export interface OnlineUnit { uid: string; name: string; hp: number; maxHp: number; down: boolean; guarding: boolean }
export interface OnlineBoard {
  viewer: PlayerId; activePlayer: PlayerId; round: number; maxRounds: number; handedOff: boolean; oneMoreUsed: number
  selfUnits: OnlineUnit[]; opponentUnits: OnlineUnit[]; canAllOut: boolean; winner: PlayerId | 'draw' | null
  reason: string | null; lastLog: string | null; timeBankMs: number; peerConnected: boolean | null; paused: boolean
}
const record = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const seat = (x: unknown): x is PlayerId => x === 'p1' || x === 'p2'
const count = (x: unknown): x is number => typeof x === 'number' && Number.isSafeInteger(x) && x >= 0
const name = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 128
function units(raw: unknown): OnlineUnit[] | null {
  if (!Array.isArray(raw) || raw.length > 4) return null
  const out: OnlineUnit[] = []
  for (const unit of raw) {
    if (!record(unit) || !name(unit.uid) || !name(unit.name) || !count(unit.hp) || !count(unit.maxHp) || unit.hp > unit.maxHp || unit.maxHp < 1 || typeof unit.down !== 'boolean' || typeof unit.guarding !== 'boolean' || out.some(u => u.uid === unit.uid)) return null
    // Copy only display fields. Opponent hidden affinities, seeds, account IDs
    // and arbitrary nested data cannot flow into the UI through this projection.
    out.push({ uid: unit.uid, name: unit.name, hp: unit.hp, maxHp: unit.maxHp, down: unit.down, guarding: unit.guarding })
  }
  return out
}
export function readOnlineBoard(snapshot: RedactedSnapshot | null): OnlineBoard | null {
  const v = snapshot?.payload.view
  if (!snapshot || !record(v) || !seat(v.viewer) || !seat(v.activePlayer) || v.activePlayer !== snapshot.activeUid || v.stateVersion !== snapshot.stateVersion || v.round !== snapshot.round || !count(v.round) || !count(v.maxRounds) || v.round > v.maxRounds + 1 || !count(v.oneMoreUsed) || typeof v.handedOff !== 'boolean' || typeof v.canAllOut !== 'boolean' || !count(v.timeBankMs)) return null
  if (v.winner !== null && v.winner !== 'draw' && !seat(v.winner)) return null
  if (['won','lost','escaped'].includes(snapshot.phase) !== (v.winner !== null)) return null
  if (v.reason !== null && !['ko', 'forfeit', 'afk', 'round-limit'].includes(String(v.reason))) return null
  if (v.lastLog !== null && (typeof v.lastLog !== 'string' || v.lastLog.length > 500)) return null
  const self = units(v.selfUnits), opponent = units(v.opponentUnits)
  if (!self || !opponent || self.some(unit => opponent.some(other => unit.uid === other.uid))) return null
  const connection = snapshot.payload.connection
  // Transport metadata is advisory but distinguishes a paused casual clock from
  // active ranked countdown. No absent field is treated as a known connection.
  const peerConnected = record(connection) && typeof connection.peerConnected === 'boolean' ? connection.peerConnected : null
  const paused = record(connection) && connection.paused === true
  return { viewer: v.viewer, activePlayer: v.activePlayer, round: v.round, maxRounds: v.maxRounds, handedOff: v.handedOff, oneMoreUsed: v.oneMoreUsed, selfUnits: v.handedOff && v.winner === null ? [] : self, opponentUnits: v.handedOff && v.winner === null ? [] : opponent, canAllOut: v.canAllOut, winner: v.winner, reason: v.reason as string | null, lastLog: v.handedOff && v.winner === null ? null : v.lastLog as string | null, timeBankMs: v.timeBankMs, peerConnected, paused }
}

/** Same ordered public projection as MatchRoomCore. Full terminal replay hash
 * includes protected state and is intentionally not recomputed by a client. */
export function publicBoardHash(snapshot: RedactedSnapshot, board: OnlineBoard): string {
  const units = (list: OnlineUnit[]) => list.map(({uid, hp, maxHp, down, guarding}) => ({uid, hp, maxHp, down, guarding}))
  const input = JSON.stringify({ version: snapshot.stateVersion, round: snapshot.round, activePlayer: board.activePlayer,
    handedOff: board.handedOff, p1: units(board.viewer === 'p1' ? board.selfUnits : board.opponentUnits), p2: units(board.viewer === 'p2' ? board.selfUnits : board.opponentUnits), oneMoreUsed: board.oneMoreUsed })
  let hash=0x811c9dc5
  for(let i=0;i<input.length;i++){hash ^= input.charCodeAt(i);hash=Math.imul(hash,0x01000193)}
  return (hash>>>0).toString(16).padStart(8,'0')
}
