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
export const MAX_REPLAY_ACTIONS = 500
export const MAX_REPLAY_CHARS = 1_000_000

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
  if (!validReplay(replay)) return { ok: false, reason: 'Invalid replay structure' }
  const compatibility = checkReplayCompatibility(replay)
  if (!compatibility.ok) return { ok: false, reason: compatibility.notice }
  let state: HotseatState
  try {
    state = createHotseatMatch(replay.config)
  } catch {
    return { ok: false, reason: 'Unknown or invalid team config' }
  }
  const expectedByStep = new Map(replay.checkpoints.map((cp) => [cp.step, cp]))
  const matchesCheckpoint = (step: number): boolean => {
    const cp = expectedByStep.get(step)
    return !cp || (cp.stateHash === hashHotseatState(state) && cp.round === state.round && cp.stateVersion === state.stateVersion)
  }
  if (!matchesCheckpoint(0)) return { ok: false, reason: 'Initial state checkpoint mismatch', step: 0 }

  for (let i = 0; i < replay.actions.length; i++) {
    const next = applyHotseatAction(state, replay.actions[i]!)
    if (next === state) return { ok: false, reason: 'Illegal or redundant action', step: i + 1 }
    state = next
    if (!matchesCheckpoint(i + 1)) return { ok: false, reason: 'Checkpoint mismatch', step: i + 1 }
  }

  if (hashHotseatState(state) !== replay.finalHash) return { ok: false, reason: 'Final hash mismatch' }
  if (state.winner !== replay.winner || state.reason !== replay.reason) return { ok: false, reason: 'Result metadata mismatch' }
  return { ok: true, finalState: state }
}

export function encodeReplay(replay: ReplayRecord): string {
  return JSON.stringify(replay)
}

const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
const boundedInt = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(value)
const hash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{8}$/.test(value)
const onlyKeys = (value: Record<string, unknown>, keys: string[]) => Object.keys(value).every((key) => keys.includes(key))
const uniqueTeam = (value: unknown): boolean => Array.isArray(value) && value.length >= 1 && value.length <= 4 &&
  value.every(identifier) && new Set(value).size === value.length

function validAction(value: unknown): boolean {
  if (!record(value)) return false
  if (value.type === 'attack') return onlyKeys(value, ['type', 'actorUid', 'targetUid']) && identifier(value.actorUid) && identifier(value.targetUid)
  if (value.type === 'guard') return onlyKeys(value, ['type', 'actorUid']) && identifier(value.actorUid)
  return ['ready', 'all-out', 'timeout', 'forfeit'].includes(String(value.type)) && onlyKeys(value, ['type']) && typeof value.type === 'string'
}

function validReplay(value: unknown): value is ReplayRecord {
  if (!record(value) || !onlyKeys(value, ['formatVersion', 'contentVersion', 'contentHash', 'config', 'actions', 'checkpoints', 'finalHash', 'winner', 'reason', 'recordedAtMs'])) return false
  if (!boundedInt(value.formatVersion, 1, 1000) || !identifier(value.contentVersion) || !hash(value.contentHash) || !hash(value.finalHash) || !boundedInt(value.recordedAtMs, 0, Number.MAX_SAFE_INTEGER)) return false
  if (value.winner !== null && value.winner !== 'p1' && value.winner !== 'p2' && value.winner !== 'draw') return false
  if (value.reason !== null && value.reason !== 'ko' && value.reason !== 'forfeit' && value.reason !== 'afk' && value.reason !== 'round-limit') return false
  const cfg = value.config
  if (!record(cfg) || !onlyKeys(cfg, ['seed', 'p1Team', 'p2Team', 'turnSeconds', 'bankSeconds', 'maxRounds']) ||
    !boundedInt(cfg.seed, 0, 0xffffffff) || !uniqueTeam(cfg.p1Team) || !uniqueTeam(cfg.p2Team) ||
    (cfg.turnSeconds !== undefined && !boundedInt(cfg.turnSeconds, 1, 300)) ||
    (cfg.bankSeconds !== undefined && !boundedInt(cfg.bankSeconds, 0, 600)) ||
    (cfg.maxRounds !== undefined && !boundedInt(cfg.maxRounds, 1, 50))) return false
  if (!Array.isArray(value.actions) || value.actions.length > MAX_REPLAY_ACTIONS || !value.actions.every(validAction)) return false
  const actionsCount = value.actions.length
  if (!Array.isArray(value.checkpoints) || value.checkpoints.length < 1 || value.checkpoints.length > actionsCount + 1) return false
  let lastStep = -1
  for (const cp of value.checkpoints) {
    if (!record(cp) || !onlyKeys(cp, ['step', 'stateVersion', 'round', 'stateHash']) ||
      !boundedInt(cp.step, 0, actionsCount) || cp.step <= lastStep ||
      !boundedInt(cp.stateVersion, 0, actionsCount) || !boundedInt(cp.round, 1, 51) || !hash(cp.stateHash)) return false
    lastStep = cp.step
  }
  return value.checkpoints[0].step === 0 && lastStep === actionsCount
}

export function decodeReplay(raw: string): { ok: true; replay: ReplayRecord } | { ok: false; error: string } {
  if (raw.length > MAX_REPLAY_CHARS) return { ok: false, error: 'Replay exceeds size limit' }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return { ok: false, error: 'Replay is not valid JSON' }
  }
  if (!validReplay(parsed)) return { ok: false, error: 'Replay has invalid fields or exceeds limits' }
  return { ok: true, replay: parsed }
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
