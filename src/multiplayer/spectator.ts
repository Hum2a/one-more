/**
 * Delayed read-only spectator stream projection (MP 14 / #111).
 * Strips all secret fields from both sides so spectators cannot ghost live play.
 * Zero React or DOM dependencies.
 */
import type { HotseatState, PlayerId } from './hotseat'

export const DEFAULT_SPECTATOR_DELAY_MS = 30_000

export interface TimestampedFrame {
  recordedAtMs: number
  stateVersion: number
  round: number
  activePlayer: PlayerId
  winner: PlayerId | 'draw' | null
  units: {
    p1: { uid: string; name: string; hp: number; maxHp: number; down: boolean }[]
    p2: { uid: string; name: string; hp: number; maxHp: number; down: boolean }[]
  }
}

export function captureSpectatorFrame(state: HotseatState, recordedAtMs: number): TimestampedFrame {
  const strip = (u: HotseatState['units']['p1'][number]) => ({
    uid: u.uid,
    name: u.name,
    hp: u.hp,
    maxHp: u.maxHp,
    down: u.down,
  })
  return {
    recordedAtMs,
    stateVersion: state.stateVersion,
    round: state.round,
    activePlayer: state.activePlayer,
    winner: state.winner,
    units: {
      p1: state.units.p1.map(strip),
      p2: state.units.p2.map(strip),
    },
  }
}

export function selectSpectatorFrame(
  frames: TimestampedFrame[],
  nowMs: number,
  delayMs = DEFAULT_SPECTATOR_DELAY_MS,
): TimestampedFrame | null {
  const cutoff = nowMs - Math.max(0, delayMs)
  let chosen: TimestampedFrame | null = null
  for (const frame of frames) {
    if (frame.recordedAtMs <= cutoff) chosen = frame
    else break
  }
  return chosen
}
