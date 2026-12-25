import { describe, expect, it, vi } from 'vitest'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { MatchClient } from './client'

const snapshot = (version: number, stateHash = '1234abcd') => ({
  stateVersion: version, round: 1, phase: 'player', activeUid: 'p1', stateHash, payload: {},
})
const welcome = (version: number) => JSON.stringify({ type: 'welcome', protocolVersion: 1, contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH, stateVersion: version, stateHash: '1234abcd', snapshot: snapshot(version) })
function fixture() {
  const messages: string[] = []
  const onSnapshot = vi.fn()
  const client = new MatchClient({ contentVersion: CONTENT_VERSION, contentHash: CONTENT_HASH, send: (raw) => messages.push(raw), onSnapshot })
  client.handleOpen()
  client.handleMessage(welcome(3))
  return { client, messages, onSnapshot }
}

describe('online reconnect transport integrity', () => {
  it('ignores old reordered frames and resyncs on malformed nested hash', () => {
    const { client, messages, onSnapshot } = fixture()
    client.handleMessage(JSON.stringify({ type: 'snapshot', stateVersion: 4, stateHash: '1234abcd', snapshot: snapshot(4) }))
    client.handleMessage(JSON.stringify({ type: 'snapshot', stateVersion: 2, stateHash: '1234abcd', snapshot: snapshot(2) }))
    expect(client.getStateVersion()).toBe(4)
    expect(onSnapshot).toHaveBeenCalledTimes(2)
    client.handleMessage(JSON.stringify({ type: 'snapshot', stateVersion: 5, stateHash: '1234abcd', snapshot: snapshot(5, 'abcdef12') }))
    expect(client.getStateVersion()).toBe(4)
    expect(JSON.parse(messages.at(-1)!)).toEqual({ type: 'resync', lastStateVersion: 4 })
  })
  it('creates collision-resistant action IDs after page reload and rejects offline intents', () => {
    const first = fixture()
    const second = fixture()
    expect(first.client.sendAction({ type: 'guard' })).not.toBe(second.client.sendAction({ type: 'guard' }))
    first.client.handleClose()
    expect(() => first.client.sendAction({ type: 'guard' })).toThrow('not connected')
    expect(() => first.client.sendForfeit()).toThrow('not connected')
    first.client.handleOpen()
    expect(first.client.getStatus()).toBe('handshaking')
    first.client.handleMessage(welcome(4))
    expect(first.client.getStateVersion()).toBe(4)
    first.client.close()
    first.client.handleMessage(welcome(5))
    expect(first.client.getStateVersion()).toBe(4)
  })
})
