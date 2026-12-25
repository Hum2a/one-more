/**
 * Authoritative, serialisable MatchRoom state controller (MP 07 / #104).
 * Decoupled from Cloudflare Durable Object bindings so it can be embedded in
 * a Hibernation-API DO and thoroughly unit-tested in isolation.
 * Zero React or DOM dependencies.
 */
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import {
  applyHotseatAction,
  createHotseatMatch,
  hashHotseatState,
  redactHotseatFor,
  type HotseatAction,
  type HotseatConfig,
  type HotseatState,
  type PlayerId,
} from '../multiplayer/hotseat'
import {
  CLOSE_CODE_VERSION_MISMATCH,
  PROTOCOL_VERSION,
  checkCompatibility,
  createCheckpointFrame,
  parseClientMessage,
  type RedactedSnapshot,
  type ServerMessage,
} from '../protocol'

export type MatchLifecycle = 'created' | 'ready-check' | 'in-progress' | 'finished' | 'abandoned'

export interface OutboundEnvelope {
  target: PlayerId | 'all'
  message: ServerMessage
  closeCode?: number
}

export interface PersistedMatchRoom {
  lifecycle: MatchLifecycle
  state: HotseatState
  ready: Record<PlayerId, boolean>
  processedActionIds: string[]
  actionCount: number
  timerDeadlineMs?: number
}

const MAX_PROCESSED_IDS = 128

/** Hash only shared public information while live. The replay/full state hash
 * includes RNG and unrevealed affinities and belongs on the server. */
function publicStateHash(state: HotseatState): string {
  if (state.winner !== null) return hashHotseatState(state)
  const units = (player: PlayerId) => state.handedOff ? [] : state.units[player].map(({ uid, hp, maxHp, down, guarding }) => ({ uid, hp, maxHp, down, guarding }))
  const input = JSON.stringify({ version: state.stateVersion, round: state.round, activePlayer: state.activePlayer,
    handedOff: state.handedOff, p1: units('p1'), p2: units('p2'), oneMoreUsed: state.oneMoreUsed })
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

function toRedactedSnapshot(state: HotseatState, viewer: PlayerId, timerDeadlineMs?: number): RedactedSnapshot {
  // The local hot-seat battle ID embeds its seed; online room identity comes
  // from the authenticated transport instead.
  const view = { ...redactHotseatFor(state, viewer), battleId: 'online-match' }
  const phase = state.winner !== null ? 'won' : 'player'
  return {
    stateVersion: state.stateVersion,
    round: state.round,
    phase,
    activeUid: state.activePlayer,
    stateHash: publicStateHash(state),
    ...(timerDeadlineMs !== undefined ? { timerDeadlineMs } : {}),
    payload: { view },
  }
}

export class MatchRoomCore {
  private lifecycle: MatchLifecycle
  private state: HotseatState
  private ready: Record<PlayerId, boolean>
  private processedActionIds: string[]
  private actionCount: number
  private timerDeadlineMs?: number

  constructor(persisted: PersistedMatchRoom) {
    this.lifecycle = persisted.lifecycle
    this.state = persisted.state
    this.ready = { ...persisted.ready }
    this.processedActionIds = [...persisted.processedActionIds]
    this.actionCount = persisted.actionCount
    this.timerDeadlineMs = persisted.timerDeadlineMs
  }

  static create(config: HotseatConfig, _nowMs = Date.now()): MatchRoomCore {
    const state = createHotseatMatch(config)
    return new MatchRoomCore({
      lifecycle: 'ready-check',
      state,
      ready: { p1: false, p2: false },
      processedActionIds: [],
      actionCount: 0,
      // The turn clock does not begin until both players are ready.
      timerDeadlineMs: undefined,
    })
  }

  static restore(persisted: PersistedMatchRoom): MatchRoomCore {
    return new MatchRoomCore(persisted)
  }

  serialize(): PersistedMatchRoom {
    return {
      lifecycle: this.lifecycle,
      state: this.state,
      ready: { ...this.ready },
      processedActionIds: [...this.processedActionIds],
      actionCount: this.actionCount,
      ...(this.timerDeadlineMs !== undefined ? { timerDeadlineMs: this.timerDeadlineMs } : {}),
    }
  }

  getLifecycle(): MatchLifecycle {
    return this.lifecycle
  }

  getStateHash(): string {
    return publicStateHash(this.state)
  }

  /** Server-only, for persistence and replay verification; never send live. */
  getAuthoritativeHash(): string {
    return hashHotseatState(this.state)
  }

  getCheckpoint(): ServerMessage {
    return createCheckpointFrame(this.state.stateVersion, this.getStateHash(), this.actionCount)
  }

  /** Direct server-side action runner (for authoritative PvP intents & tests). */
  applyAuthoritativeAction(player: PlayerId, action: HotseatAction, clientActionId: string, expectedVersion: number, nowMs = Date.now()): OutboundEnvelope[] {
    const scopedActionId = `${player}:${clientActionId}`
    if (this.processedActionIds.includes(scopedActionId)) {
      return [
        {
          target: player,
          message: {
            type: 'snapshot',
            stateVersion: this.state.stateVersion,
            stateHash: this.getStateHash(),
            snapshot: toRedactedSnapshot(this.state, player, this.timerDeadlineMs),
            ...(this.timerDeadlineMs !== undefined ? { timerDeadlineMs: this.timerDeadlineMs } : {}),
          },
        },
      ]
    }

    if (this.lifecycle === 'finished' || this.lifecycle === 'abandoned') {
      return [
        {
          target: player,
          message: {
            type: 'error',
            code: 'ILLEGAL_ACTION',
            message: 'Match is already over',
            stateVersion: this.state.stateVersion,
          },
        },
      ]
    }

    if (this.lifecycle !== 'in-progress' || !this.ready[player]) {
      return [{
        target: player,
        message: {
          type: 'error',
          code: 'ILLEGAL_ACTION',
          message: 'Both players must complete the ready check before acting',
          stateVersion: this.state.stateVersion,
        },
      }]
    }

    if (action.type !== 'forfeit' && expectedVersion !== this.state.stateVersion) {
      return [
        {
          target: player,
          message: {
            type: 'error',
            code: 'STALE_VERSION',
            message: `Expected stateVersion ${this.state.stateVersion}, got ${expectedVersion}`,
            stateVersion: this.state.stateVersion,
          },
        },
        {
          target: player,
          message: {
            type: 'snapshot',
            stateVersion: this.state.stateVersion,
            stateHash: this.getStateHash(),
            snapshot: toRedactedSnapshot(this.state, player, this.timerDeadlineMs),
            ...(this.timerDeadlineMs !== undefined ? { timerDeadlineMs: this.timerDeadlineMs } : {}),
          },
        },
      ]
    }

    if (action.type !== 'forfeit' && player !== this.state.activePlayer) {
      return [
        {
          target: player,
          message: {
            type: 'error',
            code: 'NOT_YOUR_TURN',
            message: `It is ${this.state.activePlayer.toUpperCase()}'s turn`,
            stateVersion: this.state.stateVersion,
          },
        },
      ]
    }

    if (action.type !== 'forfeit' && this.timerDeadlineMs !== undefined && nowMs >= this.timerDeadlineMs) {
      // A delayed platform alarm must not allow a late action to beat the clock.
      return this.handleTimeoutAlarm(nowMs)
    }

    const prevState = this.state
    // Automatically clear the local handoff gate for online authoritative play.
    const playable = this.state.handedOff && action.type !== 'ready'
      ? applyHotseatAction(this.state, { type: 'ready' })
      : this.state
    // A remote player may forfeit out of turn. Hot-seat's forfeit action
    // otherwise targets activePlayer, so bind this action to the sender.
    const actionState = action.type === 'forfeit' ? { ...playable, activePlayer: player } : playable
    const nextState = applyHotseatAction(actionState, action)
    if (nextState === playable && action.type !== 'ready') {
      return [
        {
          target: player,
          message: {
            type: 'error',
            code: 'ILLEGAL_ACTION',
            message: 'Action is not legal in the current state',
            stateVersion: prevState.stateVersion,
          },
        },
      ]
    }

    this.state = nextState
    this.actionCount += 1
    this.processedActionIds.push(scopedActionId)
    if (this.processedActionIds.length > MAX_PROCESSED_IDS) {
      this.processedActionIds.shift()
    }
    if (this.state.winner !== null) {
      this.lifecycle = 'finished'
      this.timerDeadlineMs = undefined
    } else {
      this.lifecycle = 'in-progress'
      if (this.state.handedOff) this.state = applyHotseatAction(this.state, { type: 'ready' })
      this.timerDeadlineMs = nowMs + this.state.turnSeconds * 1000
    }

    return this.broadcastSnapshots()
  }

  /** Handles a raw JSON WebSocket frame from a player. */
  handleMessage(player: PlayerId, raw: string, nowMs = Date.now()): OutboundEnvelope[] {
    const parsed = parseClientMessage(raw)
    if (!parsed.ok) {
      return [
        {
          target: player,
          message: {
            type: 'error',
            code: parsed.code,
            message: parsed.message,
            stateVersion: this.state.stateVersion,
          },
        },
      ]
    }

    const msg = parsed.value
    switch (msg.type) {
      case 'hello': {
        const compat = checkCompatibility(
          {
            protocolVersion: msg.protocolVersion,
            contentVersion: msg.contentVersion,
            contentHash: msg.contentHash,
          },
          {
            protocolVersion: PROTOCOL_VERSION,
            contentVersion: CONTENT_VERSION,
            contentHash: CONTENT_HASH,
          },
        )
        if (!compat.ok) {
          return [
            {
              target: player,
              closeCode: CLOSE_CODE_VERSION_MISMATCH,
              message: {
                type: 'reject',
                code: compat.code,
                reason: compat.reason,
                expectedProtocolVersion: PROTOCOL_VERSION,
                expectedContentVersion: CONTENT_VERSION,
                expectedContentHash: CONTENT_HASH,
              },
            },
          ]
        }
        this.ready[player] = true
        const starting = this.ready.p1 && this.ready.p2 && this.lifecycle === 'ready-check'
        if (this.ready.p1 && this.ready.p2 && this.lifecycle === 'ready-check') {
          this.lifecycle = 'in-progress'
          if (this.state.handedOff) {
            this.state = applyHotseatAction(this.state, { type: 'ready' })
          }
          this.timerDeadlineMs = nowMs + this.state.turnSeconds * 1000
        }
        return [
          {
            target: player,
            message: {
              type: 'welcome',
              protocolVersion: PROTOCOL_VERSION,
              contentVersion: CONTENT_VERSION,
              contentHash: CONTENT_HASH,
              stateVersion: this.state.stateVersion,
              stateHash: this.getStateHash(),
              snapshot: toRedactedSnapshot(this.state, player, this.timerDeadlineMs),
              ...(this.timerDeadlineMs !== undefined ? { timerDeadlineMs: this.timerDeadlineMs } : {}),
            },
          },
          ...(starting ? this.broadcastSnapshots().filter((item) => item.target !== player) : []),
        ]
      }
      case 'ping':
        return [{ target: player, message: { type: 'pong', sentAtMs: msg.sentAtMs, serverTimeMs: nowMs } }]
      case 'resync':
        return [
          {
            target: player,
            message: {
              type: 'snapshot',
              stateVersion: this.state.stateVersion,
              stateHash: this.getStateHash(),
              snapshot: toRedactedSnapshot(this.state, player, this.timerDeadlineMs),
              ...(this.timerDeadlineMs !== undefined ? { timerDeadlineMs: this.timerDeadlineMs } : {}),
            },
          },
        ]
      case 'forfeit':
        return this.applyAuthoritativeAction(player, { type: 'forfeit' }, msg.clientActionId, this.state.stateVersion, nowMs)
      case 'action': {
        if (msg.action.type === 'guard') {
          const actor = this.state.units[player].find((u) => u.hp > 0)
          if (!actor) {
            return [{ target: player, message: { type: 'error', code: 'ILLEGAL_ACTION', message: 'No living unit' } }]
          }
          return this.applyAuthoritativeAction(player, { type: 'guard', actorUid: actor.uid }, msg.clientActionId, msg.expectedVersion, nowMs)
        }
        if (msg.action.type === 'all-out') {
          return this.applyAuthoritativeAction(player, { type: 'all-out' }, msg.clientActionId, msg.expectedVersion, nowMs)
        }
        if (msg.action.type === 'attack') {
          const actor = this.state.units[player].find((u) => u.hp > 0)
          if (!actor) {
            return [{ target: player, message: { type: 'error', code: 'ILLEGAL_ACTION', message: 'No living unit' } }]
          }
          return this.applyAuthoritativeAction(
            player,
            { type: 'attack', actorUid: actor.uid, targetUid: msg.action.targetUid },
            msg.clientActionId,
            msg.expectedVersion,
            nowMs,
          )
        }
        return [
          {
            target: player,
            message: {
              type: 'error',
              code: 'ILLEGAL_ACTION',
              message: `Action ${msg.action.type} is not enabled in MatchRoom yet`,
              stateVersion: this.state.stateVersion,
            },
          },
        ]
      }
    }
  }

  /** Called by the Durable Object alarm() handler when a player's turn timer expires. */
  handleTimeoutAlarm(nowMs = Date.now()): OutboundEnvelope[] {
    if (this.lifecycle !== 'in-progress' || this.state.winner !== null ||
      this.timerDeadlineMs === undefined || nowMs < this.timerDeadlineMs) return []
    const timedOut = this.state.activePlayer
    this.state = applyHotseatAction(this.state, { type: 'timeout' })
    this.actionCount += 1
    if (this.state.winner !== null) {
      this.lifecycle = 'finished'
      this.timerDeadlineMs = undefined
    } else {
      // Automatically open next player's turn in online mode.
      if (this.state.handedOff) this.state = applyHotseatAction(this.state, { type: 'ready' })
      this.timerDeadlineMs = nowMs + this.state.turnSeconds * 1000
    }
    const envelopes = this.broadcastSnapshots()
    envelopes.push({
      target: timedOut,
      message: {
        type: 'checkpoint',
        stateVersion: this.state.stateVersion,
        stateHash: this.getStateHash(),
        actionCount: this.actionCount,
      },
    })
    return envelopes
  }

  private broadcastSnapshots(): OutboundEnvelope[] {
    const out: OutboundEnvelope[] = []
    for (const viewer of ['p1', 'p2'] as const) {
      out.push({
        target: viewer,
        message: {
          type: 'snapshot',
          stateVersion: this.state.stateVersion,
          stateHash: this.getStateHash(),
          snapshot: toRedactedSnapshot(this.state, viewer, this.timerDeadlineMs),
          ...(this.timerDeadlineMs !== undefined ? { timerDeadlineMs: this.timerDeadlineMs } : {}),
        },
      })
    }
    return out
  }
}
