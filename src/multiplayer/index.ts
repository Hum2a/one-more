export {
  HOTSEAT_AFK_TIMEOUT_LIMIT,
  HOTSEAT_BANK_SECONDS,
  HOTSEAT_MAX_ROUNDS,
  HOTSEAT_ONE_MORE_CAP,
  HOTSEAT_TURN_SECONDS,
  applyHotseatAction,
  canAllOut,
  createHotseatMatch,
  hashHotseatState,
  redactHotseatFor,
  replayHotseatMatch,
} from './hotseat'

export type {
  EndReason,
  HotseatAction,
  HotseatConfig,
  HotseatLogEntry,
  HotseatState,
  HotseatUnit,
  PlayerId,
  RedactedHotseatUnit,
  RedactedHotseatView,
} from './hotseat'

export {
  MAX_SAVED_REPLAYS,
  REPLAY_FORMAT_VERSION,
  appendToReplayLibrary,
  buildReplayTimeline,
  checkReplayCompatibility,
  decodeReplay,
  encodeReplay,
  recordHotseatReplay,
  stepIndexForRound,
  verifyReplay,
} from './replay'

export type {
  ReplayCheckpoint,
  ReplayCompatibility,
  ReplayRecord,
  ReplayTimelineStep,
  ReplayVerifyResult,
} from './replay'

export { MatchClient, reconnectDelayMs } from './client'
export type { ConnectionStatus, MatchClientOptions } from './client'

export { allowedRatingRange, dequeuePlayer, enqueuePlayer, findMatches } from './matchmaking'
export type { MatchPair, QueueEntry } from './matchmaking'

export { DEFAULT_RATING, expectedScore, rankTierFor, softResetRating, updateElo } from './ranked'
export type { RankTier } from './ranked'

export { DEFAULT_GRACE_MS, createDisconnectTracker, isGraceExpired, markDisconnected, markReconnected } from './reconnect'
export type { DisconnectTracker } from './reconnect'

export { DEFAULT_SPECTATOR_DELAY_MS, captureSpectatorFrame, selectSpectatorFrame } from './spectator'
export type { TimestampedFrame } from './spectator'
