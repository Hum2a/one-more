import { describe, expect, it } from 'vitest'
import {
  CLOSE_CODE_VERSION_MISMATCH,
  MAX_MESSAGE_BYTES,
  PROTOCOL_VERSION,
  checkCompatibility,
  createCheckpointFrame,
  parseClientMessage,
  parseServerMessage,
  utf8ByteLength,
  validateClientMessage,
  validateServerMessage,
} from './index'
import indexSource from './index.ts?raw'
import messagesSource from './messages.ts?raw'
import vectors from './vectors.json'

describe('shared multiplayer protocol (MP 03 / #100)', () => {
  it('validates all committed valid client vectors', () => {
    for (const msg of vectors.validClientMessages) {
      expect(validateClientMessage(msg).ok, JSON.stringify(msg)).toBe(true)
    }
  })

  it('rejects all committed invalid client vectors', () => {
    for (const msg of vectors.invalidClientMessages) {
      expect(validateClientMessage(msg).ok, JSON.stringify(msg)).toBe(false)
    }
  })

  it('validates all committed valid server vectors', () => {
    for (const msg of vectors.validServerMessages) {
      expect(validateServerMessage(msg).ok, JSON.stringify(msg)).toBe(true)
    }
  })

  it('rejects all committed invalid server vectors', () => {
    for (const msg of vectors.invalidServerMessages) {
      expect(validateServerMessage(msg).ok, JSON.stringify(msg)).toBe(false)
    }
  })

  it('rejects malformed JSON and payloads over MAX_MESSAGE_BYTES', () => {
    expect(parseClientMessage('{bad json')).toMatchObject({ ok: false, code: 'INVALID_MESSAGE' })
    const huge = JSON.stringify({ type: 'forfeit', clientActionId: 'x'.repeat(MAX_MESSAGE_BYTES) })
    expect(utf8ByteLength(huge)).toBeGreaterThan(MAX_MESSAGE_BYTES)
    expect(parseClientMessage(huge)).toMatchObject({ ok: false, code: 'PAYLOAD_TOO_LARGE' })
    expect(parseServerMessage(huge)).toMatchObject({ ok: false, code: 'PAYLOAD_TOO_LARGE' })
  })

  it('enforces protocol and content compatibility matrix', () => {
    const server = { protocolVersion: PROTOCOL_VERSION, contentVersion: 'sim-2', contentHash: 'hash-a' }
    expect(checkCompatibility(server, server)).toEqual({ ok: true })
    expect(checkCompatibility({ ...server, protocolVersion: PROTOCOL_VERSION + 1 }, server)).toMatchObject({
      ok: false,
      code: 'PROTOCOL_MISMATCH',
    })
    expect(checkCompatibility({ ...server, contentVersion: 'sim-3' }, server)).toMatchObject({
      ok: false,
      code: 'CONTENT_MISMATCH',
    })
    expect(checkCompatibility({ ...server, contentHash: 'hash-b' }, server)).toMatchObject({
      ok: false,
      code: 'CONTENT_MISMATCH',
    })
    expect(CLOSE_CODE_VERSION_MISMATCH).toBe(4409)
  })

  it('creates valid checkpoint frames for desync detection', () => {
    const frame = createCheckpointFrame(7, 'deadbeef', 12)
    expect(validateServerMessage(frame)).toEqual({ ok: true, value: frame })
  })

  it('keeps zero dependencies on React or DOM globals', () => {
    for (const source of [messagesSource, indexSource]) {
      expect(source).not.toMatch(/from\s+['"]react/)
      expect(source).not.toMatch(/\b(window|document|localStorage)\b/)
    }
  })
})
