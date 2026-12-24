/**
 * Deterministic replay recording, verification, compatibility checking, and
 * playback timeline helpers (MP 05 / #102).
 * Contains zero assets, zero React imports, and zero DOM globals.
 */
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import {
  applyHotseatAction,
  createHotseatMatch,
  hashHotseatState,
  type EndReason,
  type HotseatAction,
  type HotseatConfig,
  type HotseatState,
  type PlayerId,
} from './hotseat'

export const REPLAY_FORMAT_VERSION = 1
export const MAX_SAVED_REPLAYS = 20

export interface ReplayCheckpoint {
  step: number
  stateVersion: number
  round: number
  stateHash: string
}

export interface ReplayRecord {
  formatVersion: number
  contentVersion: string
  contentHash: string
  config: HotseatConfig
  actions: HotseatAction[]
  checkpoints: ReplayCheckpoint[]
  finalHash: string
  winner: PlayerId | 'draw' | null
  reason: EndReason | null
  recordedAtMs: number
}

export type ReplayCompatibility =
  | { ok: true }
  | { ok: false; code: 'FORMAT_MISMATCH' | 'CONTENT_MISMATCH'; notice: string }

export type ReplayVerifyResult =
  | { ok: true; finalState: HotseatState }
  | { ok: false; reason: string; step?: number }

export interface ReplayTimelineStep {
  step: number
  round: number
  stateVersion: number
  stateHash: string
  lastText: string | null
  action: HotseatAction | null
}

export function recordHotseatReplay(
  config: HotseatConfig,
  actions: HotseatAction[],
  recordedAtMs = Date.now(),
  checkpointEvery = 5,
): ReplayRecord {
  let state = createHotseatMatch(config)
  const checkpoints: ReplayCheckpoint[] = [
    { step: 0, stateVersion: state.stateVersion, round: state.round, stateHash: hashHotseatState(state) },
  ]
  const stepSize = Math.max(1, checkpointEvery)
  for (let i = 0; i < actions.length; i++) {
    state = applyHotseatAction(state, actions[i]!)
    if ((i + 1) % stepSize === 0 || i === actions.length - 1) {
      checkpoints.push({
        step: i + 1,
        stateVersion: state.stateVersion,
        round: state.round,
        stateHash: hashHotseatState(state),
      })
    }
  }
  return {
    formatVersion: REPLAY_FORMAT_VERSION,
    contentVersion: CONTENT_VERSION,
    contentHash: CONTENT_HASH,
    config: {
      seed: config.seed >>> 0,
      p1Team: [...config.p1Team],
      p2Team: [...config.p2Team],
      ...(config.turnSeconds !== undefined ? { turnSeconds: config.turnSeconds } : {}),
      ...(config.bankSeconds !== undefined ? { bankSeconds: config.bankSeconds } : {}),
      ...(config.maxRounds !== undefined ? { maxRounds: config.maxRounds } : {}),
    },
    actions: actions.map((a) => ({ ...a })),
    checkpoints,
    finalHash: hashHotseatState(state),
    winner: state.winner,
    reason: state.reason,
    recordedAtMs,
  }
}

export function checkReplayCompatibility(
  replay: Pick<ReplayRecord, 'formatVersion' | 'contentVersion' | 'contentHash'>,
  currentVersion = CONTENT_VERSION,
  currentHash = CONTENT_HASH,
): ReplayCompatibility {
  if (replay.formatVersion !== REPLAY_FORMAT_VERSION) {
    return {
      ok: false,
      code: 'FORMAT_MISMATCH',
      notice: `This replay uses format v${replay.formatVersion}; this build expects v${REPLAY_FORMAT_VERSION}.`,
    }
  }
  if (replay.contentVersion !== currentVersion || replay.contentHash !== currentHash) {
    return {
      ok: false,
      code: 'CONTENT_MISMATCH',
      notice: `Recorded on content ${replay.contentVersion} (${replay.contentHash}); current build is ${currentVersion} (${currentHash}). Playback may differ.`,
    }
  }
  return { ok: true }
}

/** Re-simulates a replay from scratch and verifies every checkpoint and final hash. */
export function verifyReplay(replay: ReplayRecord): ReplayVerifyResult {
  let state = createHotseatMatch(replay.config)
  const expectedByStep = new Map(replay.checkpoints.map((cp) => [cp.step, cp]))

  const startCp = expectedByStep.get(0)
  if (startCp && hashHotseatState(state) !== startCp.stateHash) {
    return { ok: false, reason: 'Initial state hash mismatch', step: 0 }
  }

  for (let i = 0; i < replay.actions.length; i++) {
    state = applyHotseatAction(state, replay.actions[i]!)
    const cp = expectedByStep.get(i + 1)
    if (cp && hashHotseatState(state) !== cp.stateHash) {
      return { ok: false, reason: `Checkpoint hash mismatch at step ${i + 1}`, step: i + 1 }
    }
  }

  const finalHash = hashHotseatState(state)
  if (finalHash !== replay.finalHash) {
    return { ok: false, reason: `Final hash mismatch: expected ${replay.finalHash}, got ${finalHash}` }
  }
  return { ok: true, finalState: state }
}

export function encodeReplay(replay: ReplayRecord): string {
  return JSON.stringify(replay)
}

export function decodeReplay(raw: string): { ok: true; replay: ReplayRecord } | { ok: false; error: string } {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'Replay is not valid JSON' }
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: 'Replay must be an object' }
  }
  const obj = parsed as Partial<ReplayRecord>
  if (
    typeof obj.formatVersion !== 'number' ||
    typeof obj.contentVersion !== 'string' ||
    typeof obj.contentHash !== 'string' ||
    typeof obj.finalHash !== 'string' ||
    typeof obj.recordedAtMs !== 'number' ||
    !Array.isArray(obj.actions) ||
    !Array.isArray(obj.checkpoints) ||
    typeof obj.config !== 'object' ||
    obj.config === null
  ) {
    return { ok: false, error: 'Replay is missing required fields' }
  }
  return { ok: true, replay: obj as ReplayRecord }
}

/** Keeps the most recent `max` replays in a local library ring buffer. */
export function appendToReplayLibrary(
  library: ReplayRecord[],
  replay: ReplayRecord,
  max = MAX_SAVED_REPLAYS,
): ReplayRecord[] {
  const limit = Math.max(1, max)
  return [replay, ...library].slice(0, limit)
}

/** Builds a step-by-step playback timeline with round metadata for viewer controls. */
export function buildReplayTimeline(replay: ReplayRecord): ReplayTimelineStep[] {
  let state = createHotseatMatch(replay.config)
  const steps: ReplayTimelineStep[] = [
    {
      step: 0,
      round: state.round,
      stateVersion: state.stateVersion,
      stateHash: hashHotseatState(state),
      lastText: state.log[state.log.length - 1]?.text ?? null,
      action: null,
    },
  ]
  for (let i = 0; i < replay.actions.length; i++) {
    const action = replay.actions[i]!
    state = applyHotseatAction(state, action)
    steps.push({
      step: i + 1,
      round: state.round,
      stateVersion: state.stateVersion,
      stateHash: hashHotseatState(state),
      lastText: state.log[state.log.length - 1]?.text ?? null,
      action,
    })
  }
  return steps
}

/** Finds the first timeline step index belonging to the requested round. */
export function stepIndexForRound(timeline: ReplayTimelineStep[], targetRound: number): number {
  const idx = timeline.findIndex((s) => s.round >= targetRound)
  return idx === -1 ? Math.max(0, timeline.length - 1) : idx
}
