/**
 * Shared multiplayer protocol contract for client and authoritative server (MP 03 / #100).
 * Uses small typed runtime validators (matching src/game/schema.ts) with zero external,
 * React, or DOM dependencies so both the browser and Cloudflare Workers import it directly.
 */
import type { Action, BattleEvent, DemandKind } from '../engine/types'
import { AILMENTS, BUFF_STATS, ELEMENTS } from '../game/schema'

/** Bump when wire format changes in a way older clients/servers cannot read. */
export const PROTOCOL_VERSION = 1

/** Maximum allowed inbound WebSocket message payload size in bytes (ADR 0003). */
export const MAX_MESSAGE_BYTES = 16_384

/** WebSocket close code sent on protocol or content version mismatch (ADR 0003). */
export const CLOSE_CODE_VERSION_MISMATCH = 4409

export type RejectCode = 'PROTOCOL_MISMATCH' | 'CONTENT_MISMATCH' | 'UNAUTHORIZED' | 'ROOM_FULL'

export type ErrorCode =
  | 'INVALID_MESSAGE'
  | 'PAYLOAD_TOO_LARGE'
  | 'NOT_YOUR_TURN'
  | 'STALE_VERSION'
  | 'ILLEGAL_ACTION'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'

export interface HandshakeInfo {
  protocolVersion: number
  contentVersion: string
  contentHash: string
}

export interface RedactedSnapshot {
  stateVersion: number
  round: number
  phase: 'player' | 'enemy' | 'holdup' | 'won' | 'lost' | 'escaped'
  activeUid: string
  stateHash: string
  timerDeadlineMs?: number
  payload: Record<string, unknown>
}

export type ClientMessage =
  | {
      type: 'hello'
      protocolVersion: number
      contentVersion: string
      contentHash: string
      lastStateVersion?: number
      resumeToken?: string
    }
  | {
      type: 'action'
      clientActionId: string
      expectedVersion: number
      action: Action
    }
  | { type: 'resync'; lastStateVersion: number }
  | { type: 'forfeit'; clientActionId: string }
  | { type: 'ping'; sentAtMs: number }

export type ServerMessage =
  | {
      type: 'welcome'
      protocolVersion: number
      contentVersion: string
      contentHash: string
      stateVersion: number
      stateHash: string
      snapshot: RedactedSnapshot
      timerDeadlineMs?: number
    }
  | {
      type: 'reject'
      code: RejectCode
      reason: string
      expectedProtocolVersion?: number
      expectedContentVersion?: string
      expectedContentHash?: string
    }
  | {
      type: 'events'
      stateVersion: number
      stateHash: string
      events: BattleEvent[]
      snapshot: RedactedSnapshot
      timerDeadlineMs?: number
    }
  | {
      type: 'snapshot'
      stateVersion: number
      stateHash: string
      snapshot: RedactedSnapshot
      timerDeadlineMs?: number
    }
  | {
      type: 'checkpoint'
      stateVersion: number
      stateHash: string
      actionCount: number
    }
  | {
      type: 'error'
      code: ErrorCode
      message: string
      stateVersion?: number
    }
  | { type: 'pong'; sentAtMs: number; serverTimeMs: number }

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; code: ErrorCode; message: string }

export type CompatibilityResult =
  | { ok: true }
  | { ok: false; code: 'PROTOCOL_MISMATCH' | 'CONTENT_MISMATCH'; reason: string }

const DEMAND_KINDS: readonly DemandKind[] = ['money', 'item', 'recruit']
const REJECT_CODES: readonly RejectCode[] = ['PROTOCOL_MISMATCH', 'CONTENT_MISMATCH', 'UNAUTHORIZED', 'ROOM_FULL']
const ERROR_CODES: readonly ErrorCode[] = [
  'INVALID_MESSAGE',
  'PAYLOAD_TOO_LARGE',
  'NOT_YOUR_TURN',
  'STALE_VERSION',
  'ILLEGAL_ACTION',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
]
const PHASES = ['player', 'enemy', 'holdup', 'won', 'lost', 'escaped'] as const
const EVENT_KINDS = [
  'damage', 'heal', 'miss', 'weak', 'crit', 'resist', 'null', 'drain', 'repel', 'down',
  'one-more', 'baton', 'holdup', 'all-out', 'buff', 'status', 'guard', 'item', 'info',
  'win', 'lose', 'technical', 'negotiate', 'charge', 'summon', 'switch', 'escape',
  'instant', 'barrier', 'counter', 'gun',
] as const

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

const isNonEmptyString = (v: unknown, max = 128): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= max

const isSafeNonNegativeInt = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0

const hasOnlyKeys = (obj: Record<string, unknown>, allowed: readonly string[]): boolean =>
  Object.keys(obj).every((k) => allowed.includes(k))

const fail = (message: string, code: ErrorCode = 'INVALID_MESSAGE'): ValidationResult<never> => ({
  ok: false,
  code,
  message,
})

/** Checks UTF-8 byte length without relying on Node Buffer or DOM globals. */
export function utf8ByteLength(text: string): number {
  let bytes = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code <= 0x7f) bytes += 1
    else if (code <= 0x7ff) bytes += 2
    else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4
      i++
    } else bytes += 3
  }
  return bytes
}

/** Validates protocol and content compatibility during the `hello` handshake. */
export function checkCompatibility(client: HandshakeInfo, server: HandshakeInfo): CompatibilityResult {
  if (client.protocolVersion !== server.protocolVersion) {
    return {
      ok: false,
      code: 'PROTOCOL_MISMATCH',
      reason: `Expected protocolVersion ${server.protocolVersion}, received ${client.protocolVersion}`,
    }
  }
  if (client.contentVersion !== server.contentVersion || client.contentHash !== server.contentHash) {
    return {
      ok: false,
      code: 'CONTENT_MISMATCH',
      reason: `Content mismatch: expected ${server.contentVersion} (${server.contentHash}), received ${client.contentVersion} (${client.contentHash})`,
    }
  }
  return { ok: true }
}

/** Builds a compact checkpoint frame used by client and server to detect state desyncs (#29). */
export function createCheckpointFrame(stateVersion: number, stateHash: string, actionCount: number): ServerMessage {
  return { type: 'checkpoint', stateVersion, stateHash, actionCount }
}

export function validateAction(value: unknown): ValidationResult<Action> {
  if (!isRecord(value) || typeof value.type !== 'string') return fail('action must be an object with a string type')
  switch (value.type) {
    case 'attack':
    case 'gun':
    case 'baton':
    case 'analyze':
    case 'down-shot':
      if (!hasOnlyKeys(value, ['type', 'targetUid']) || !isNonEmptyString(value.targetUid)) {
        return fail(`${value.type} requires targetUid`)
      }
      return { ok: true, value: value as Action }
    case 'skill':
      if (
        !hasOnlyKeys(value, ['type', 'skillId', 'targetUid']) ||
        !isNonEmptyString(value.skillId) ||
        (value.targetUid !== undefined && !isNonEmptyString(value.targetUid))
      ) {
        return fail('skill requires skillId and optional targetUid')
      }
      return { ok: true, value: value as Action }
    case 'item':
      if (
        !hasOnlyKeys(value, ['type', 'itemId', 'targetUid']) ||
        !isNonEmptyString(value.itemId) ||
        !isNonEmptyString(value.targetUid)
      ) {
        return fail('item requires itemId and targetUid')
      }
      return { ok: true, value: value as Action }
    case 'guard':
    case 'all-out':
    case 'spare':
    case 'escape':
      if (!hasOnlyKeys(value, ['type'])) return fail(`${value.type} accepts no extra fields`)
      return { ok: true, value: value as Action }
    case 'negotiate':
      if (
        !hasOnlyKeys(value, ['type', 'demand', 'targetUid']) ||
        !DEMAND_KINDS.includes(value.demand as DemandKind) ||
        !isNonEmptyString(value.targetUid)
      ) {
        return fail('negotiate requires valid demand and targetUid')
      }
      return { ok: true, value: value as Action }
    case 'switch':
      if (!hasOnlyKeys(value, ['type', 'personaId']) || !isNonEmptyString(value.personaId)) {
        return fail('switch requires personaId')
      }
      return { ok: true, value: value as Action }
    default:
      return fail(`unknown action type: ${value.type}`)
  }
}

function validateSnapshot(value: unknown): ValidationResult<RedactedSnapshot> {
  if (!isRecord(value)) return fail('snapshot must be an object')
  if (!hasOnlyKeys(value, ['stateVersion', 'round', 'phase', 'activeUid', 'stateHash', 'timerDeadlineMs', 'payload'])) {
    return fail('snapshot has unknown fields')
  }
  if (!isSafeNonNegativeInt(value.stateVersion)) return fail('snapshot.stateVersion must be a non-negative integer')
  if (!isSafeNonNegativeInt(value.round)) return fail('snapshot.round must be a non-negative integer')
  if (!PHASES.includes(value.phase as (typeof PHASES)[number])) return fail('snapshot.phase is invalid')
  if (!isNonEmptyString(value.activeUid)) return fail('snapshot.activeUid must be a non-empty string')
  if (!isNonEmptyString(value.stateHash, 64)) return fail('snapshot.stateHash must be a non-empty string')
  if (value.timerDeadlineMs !== undefined && !isSafeNonNegativeInt(value.timerDeadlineMs)) {
    return fail('snapshot.timerDeadlineMs must be a non-negative integer')
  }
  if (!isRecord(value.payload)) return fail('snapshot.payload must be an object')
  return { ok: true, value: value as unknown as RedactedSnapshot }
}

function validateEvent(value: unknown): boolean {
  if (!isRecord(value)) return false
  if (!EVENT_KINDS.includes(value.kind as (typeof EVENT_KINDS)[number])) return false
  if (typeof value.text !== 'string' || value.text.length > 500) return false
  if (value.element !== undefined && !ELEMENTS.includes(value.element as (typeof ELEMENTS)[number])) return false
  if (value.stat !== undefined && !BUFF_STATS.includes(value.stat as (typeof BUFF_STATS)[number])) return false
  if (value.ailment !== undefined && !AILMENTS.includes(value.ailment as (typeof AILMENTS)[number])) return false
  return true
}

export function validateClientMessage(value: unknown): ValidationResult<ClientMessage> {
  if (!isRecord(value) || typeof value.type !== 'string') return fail('message must be an object with a string type')
  switch (value.type) {
    case 'hello':
      if (!hasOnlyKeys(value, ['type', 'protocolVersion', 'contentVersion', 'contentHash', 'lastStateVersion', 'resumeToken'])) {
        return fail('hello has unknown fields')
      }
      if (!isSafeNonNegativeInt(value.protocolVersion)) return fail('hello.protocolVersion must be a non-negative integer')
      if (!isNonEmptyString(value.contentVersion, 64)) return fail('hello.contentVersion is required')
      if (!isNonEmptyString(value.contentHash, 64)) return fail('hello.contentHash is required')
      if (value.lastStateVersion !== undefined && !isSafeNonNegativeInt(value.lastStateVersion)) {
        return fail('hello.lastStateVersion must be a non-negative integer')
      }
      if (value.resumeToken !== undefined && !isNonEmptyString(value.resumeToken, 256)) {
        return fail('hello.resumeToken must be a non-empty string')
      }
      return { ok: true, value: value as ClientMessage }
    case 'action': {
      if (!hasOnlyKeys(value, ['type', 'clientActionId', 'expectedVersion', 'action'])) {
        return fail('action message has unknown fields')
      }
      if (!isNonEmptyString(value.clientActionId, 128)) return fail('action.clientActionId is required')
      if (!isSafeNonNegativeInt(value.expectedVersion)) return fail('action.expectedVersion must be a non-negative integer')
      const action = validateAction(value.action)
      if (!action.ok) return action
      return { ok: true, value: value as ClientMessage }
    }
    case 'resync':
      if (!hasOnlyKeys(value, ['type', 'lastStateVersion']) || !isSafeNonNegativeInt(value.lastStateVersion)) {
        return fail('resync requires non-negative integer lastStateVersion')
      }
      return { ok: true, value: value as ClientMessage }
    case 'forfeit':
      if (!hasOnlyKeys(value, ['type', 'clientActionId']) || !isNonEmptyString(value.clientActionId, 128)) {
        return fail('forfeit requires clientActionId')
      }
      return { ok: true, value: value as ClientMessage }
    case 'ping':
      if (!hasOnlyKeys(value, ['type', 'sentAtMs']) || !isSafeNonNegativeInt(value.sentAtMs)) {
        return fail('ping requires non-negative integer sentAtMs')
      }
      return { ok: true, value: value as ClientMessage }
    default:
      return fail(`unknown client message type: ${value.type}`)
  }
}

export function validateServerMessage(value: unknown): ValidationResult<ServerMessage> {
  if (!isRecord(value) || typeof value.type !== 'string') return fail('message must be an object with a string type')
  switch (value.type) {
    case 'welcome': {
      if (!hasOnlyKeys(value, ['type', 'protocolVersion', 'contentVersion', 'contentHash', 'stateVersion', 'stateHash', 'snapshot', 'timerDeadlineMs'])) {
        return fail('welcome has unknown fields')
      }
      if (!isSafeNonNegativeInt(value.protocolVersion)) return fail('welcome.protocolVersion invalid')
      if (!isNonEmptyString(value.contentVersion, 64) || !isNonEmptyString(value.contentHash, 64)) {
        return fail('welcome content fields invalid')
      }
      if (!isSafeNonNegativeInt(value.stateVersion) || !isNonEmptyString(value.stateHash, 64)) {
        return fail('welcome state fields invalid')
      }
      if (value.timerDeadlineMs !== undefined && !isSafeNonNegativeInt(value.timerDeadlineMs)) {
        return fail('welcome.timerDeadlineMs invalid')
      }
      const snap = validateSnapshot(value.snapshot)
      if (!snap.ok) return snap
      return { ok: true, value: value as unknown as ServerMessage }
    }
    case 'reject':
      if (!hasOnlyKeys(value, ['type', 'code', 'reason', 'expectedProtocolVersion', 'expectedContentVersion', 'expectedContentHash'])) {
        return fail('reject has unknown fields')
      }
      if (!REJECT_CODES.includes(value.code as RejectCode)) return fail('reject.code invalid')
      if (!isNonEmptyString(value.reason, 500)) return fail('reject.reason invalid')
      return { ok: true, value: value as ServerMessage }
    case 'events': {
      if (!hasOnlyKeys(value, ['type', 'stateVersion', 'stateHash', 'events', 'snapshot', 'timerDeadlineMs'])) {
        return fail('events has unknown fields')
      }
      if (!isSafeNonNegativeInt(value.stateVersion) || !isNonEmptyString(value.stateHash, 64)) {
        return fail('events state fields invalid')
      }
      if (!Array.isArray(value.events) || !value.events.every(validateEvent)) {
        return fail('events.events contains an invalid event')
      }
      const snap = validateSnapshot(value.snapshot)
      if (!snap.ok) return snap
      return { ok: true, value: value as unknown as ServerMessage }
    }
    case 'snapshot': {
      if (!hasOnlyKeys(value, ['type', 'stateVersion', 'stateHash', 'snapshot', 'timerDeadlineMs'])) {
        return fail('snapshot has unknown fields')
      }
      if (!isSafeNonNegativeInt(value.stateVersion) || !isNonEmptyString(value.stateHash, 64)) {
        return fail('snapshot state fields invalid')
      }
      const snap = validateSnapshot(value.snapshot)
      if (!snap.ok) return snap
      return { ok: true, value: value as unknown as ServerMessage }
    }
    case 'checkpoint':
      if (
        !hasOnlyKeys(value, ['type', 'stateVersion', 'stateHash', 'actionCount']) ||
        !isSafeNonNegativeInt(value.stateVersion) ||
        !isNonEmptyString(value.stateHash, 64) ||
        !isSafeNonNegativeInt(value.actionCount)
      ) {
        return fail('checkpoint fields invalid')
      }
      return { ok: true, value: value as ServerMessage }
    case 'error':
      if (!hasOnlyKeys(value, ['type', 'code', 'message', 'stateVersion'])) return fail('error has unknown fields')
      if (!ERROR_CODES.includes(value.code as ErrorCode)) return fail('error.code invalid')
      if (!isNonEmptyString(value.message, 500)) return fail('error.message invalid')
      if (value.stateVersion !== undefined && !isSafeNonNegativeInt(value.stateVersion)) {
        return fail('error.stateVersion invalid')
      }
      return { ok: true, value: value as ServerMessage }
    case 'pong':
      if (
        !hasOnlyKeys(value, ['type', 'sentAtMs', 'serverTimeMs']) ||
        !isSafeNonNegativeInt(value.sentAtMs) ||
        !isSafeNonNegativeInt(value.serverTimeMs)
      ) {
        return fail('pong fields invalid')
      }
      return { ok: true, value: value as ServerMessage }
    default:
      return fail(`unknown server message type: ${value.type}`)
  }
}

export function parseClientMessage(raw: string): ValidationResult<ClientMessage> {
  if (utf8ByteLength(raw) > MAX_MESSAGE_BYTES) {
    return fail(`message exceeds ${MAX_MESSAGE_BYTES} byte limit`, 'PAYLOAD_TOO_LARGE')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return fail('message is not valid JSON')
  }
  return validateClientMessage(parsed)
}

export function parseServerMessage(raw: string): ValidationResult<ServerMessage> {
  if (utf8ByteLength(raw) > MAX_MESSAGE_BYTES) {
    return fail(`message exceeds ${MAX_MESSAGE_BYTES} byte limit`, 'PAYLOAD_TOO_LARGE')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return fail('message is not valid JSON')
  }
  return validateServerMessage(parsed)
}
