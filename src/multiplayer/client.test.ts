import { describe, expect, it, vi } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { MatchClient, reconnectDelayMs } from './client'
import clientSource from './client.ts?raw'

describe('MatchClient online PvP client (MP 08 / #105)', () => {
  it('completes handshake, tracks RTT, and sends monotonic clientActionIds', () => {
    let clock = 1000
    const sent: string[] = []
    const onRtt = vi.fn()
    const client = new MatchClient({
      contentVersion: CONTENT_VERSION,
      contentHash: CONTENT_HASH,
      send: (raw) => sent.push(raw),
      onRtt,
      now: () => clock,
    })

    client.handleOpen()
    expect(client.getStatus()).toBe('handshaking')
    expect(JSON.parse(sent[0]!)).toMatchObject({ type: 'hello', contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH })

    client.handleMessage(
      JSON.stringify({
        type: 'welcome',
        protocolVersion: 1,
        contentVersion: CONTENT_VERSION,
        contentHash: CONTENT_HASH,
        stateVersion: 2,
        stateHash: 'aaaa1111',
        snapshot: { stateVersion: 2, round: 1, phase: 'player', activeUid: 'p1', stateHash: 'aaaa1111', payload: {} },
      }),
    )
    expect(client.getStatus()).toBe('connected')
    expect(client.getStateVersion()).toBe(2)

    client.sendPing()
    clock = 1042
    client.handleMessage(JSON.stringify({ type: 'pong', sentAtMs: 1000, serverTimeMs: 1020 }))
    expect(client.getLastRttMs()).toBe(42)
    expect(onRtt).toHaveBeenCalledWith(42)

    const id1 = client.sendAction({ type: 'guard' })
    const id2 = client.sendForfeit()
    expect(id1).not.toBe(id2)
  })

  it('automatically requests resync on checkpoint hash mismatch (desync fault)', () => {
    const sent: string[] = []
    const onDesync = vi.fn()
    const client = new MatchClient({
      contentVersion: CONTENT_VERSION,
      contentHash: CONTENT_HASH,
      send: (raw) => sent.push(raw),
      onDesync,
    })
    client.handleMessage(
      JSON.stringify({
        type: 'welcome',
        protocolVersion: 1,
        contentVersion: CONTENT_VERSION,
        contentHash: CONTENT_HASH,
        stateVersion: 5,
        stateHash: 'goodhash',
        snapshot: { stateVersion: 5, round: 2, phase: 'player', activeUid: 'p1', stateHash: 'goodhash', payload: {} },
      }),
    )

    client.handleMessage(JSON.stringify({ type: 'checkpoint', stateVersion: 5, stateHash: 'badhash!', actionCount: 5 }))
    expect(onDesync).toHaveBeenCalledWith('goodhash', 'badhash!', 5)
    expect(JSON.parse(sent[sent.length - 1]!)).toEqual({ type: 'resync', lastStateVersion: 5 })
  })

  it('handles reject and exponential reconnect backoff cleanly', () => {
    const onReject = vi.fn()
    const client = new MatchClient({
      contentVersion: CONTENT_VERSION,
      contentHash: CONTENT_HASH,
      send: () => {},
      onReject,
    })
    client.handleMessage(JSON.stringify({ type: 'reject', code: 'CONTENT_MISMATCH', reason: 'Refresh needed' }))
    expect(client.getStatus()).toBe('rejected')
    expect(onReject).toHaveBeenCalledWith('CONTENT_MISMATCH', 'Refresh needed')
    expect(reconnectDelayMs(0)).toBe(500)
    expect(reconnectDelayMs(3)).toBe(4000)
    expect(reconnectDelayMs(20)).toBe(15_000)
  })

  it('keeps zero React or DOM dependencies', () => {
    expect(clientSource).not.toMatch(/from\s+['"]react/)
    expect(clientSource).not.toMatch(/\b(window|document|localStorage)\b/)
  })
})
