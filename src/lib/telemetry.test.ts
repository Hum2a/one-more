import { describe, expect, it, beforeEach } from 'vitest'
import { applyAction, createBattle, hashState } from '../engine'
import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import {
  APP_VERSION, MAX_MESSAGE_CHARS, TELEMETRY_STORAGE_KEY, buildDebugBundle, configureTelemetry, debugBundleText,
  fpsBucket, listTelemetryEvents, recordError, recordEvent, resetTelemetryForTests, scrubText, setDebugContext,
} from './telemetry'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    values,
  }
}

describe('telemetry', () => {
  beforeEach(() => resetTelemetryForTests())

  it('records nothing until the user opts in', () => {
    const storage = memoryStorage()
    configureTelemetry({ optedIn: false, storage })
    expect(recordEvent({ name: 'session_boot' })).toBeNull()
    expect(listTelemetryEvents()).toEqual([])
    expect(storage.values.get(TELEMETRY_STORAGE_KEY)).toContain('"events":[]')
    configureTelemetry({ optedIn: true, storage })
    expect(recordEvent({ name: 'battle_started', mode: 'quick', difficulty: 'normal' })?.name).toBe('battle_started')
    expect(listTelemetryEvents()).toHaveLength(1)
    expect(storage.values.get(TELEMETRY_STORAGE_KEY)).toContain('battle_started')
  })

  it('scrubs emails and long numbers and caps message length', () => {
    expect(scrubText('crash for a@b.co token 123456789')).toBe('crash for [redacted] token [redacted]')
    expect(scrubText('x'.repeat(400)).length).toBe(MAX_MESSAGE_CHARS)
  })

  it('builds a replayable debug bundle with seed and action log, no PII fields', () => {
    configureTelemetry({ optedIn: true, storage: memoryStorage() })
    setDebugContext({
      battle: {
        seed: 42,
        partyIds: ['joker'],
        enemyIds: ['slime'],
        difficulty: 'normal',
        steps: [{ kind: 'action', action: { type: 'attack', targetUid: 'e0' } }],
        stateHash: 'deadbeef',
        contentVersion: CONTENT_VERSION,
      },
    })
    recordError(new Error('boom 99999999 from user@example.com'))
    const bundle = buildDebugBundle()
    expect(bundle.format).toBe('one-more.debug')
    expect(bundle.appVersion).toBe(APP_VERSION)
    expect(bundle.contentVersion).toBe(CONTENT_VERSION)
    expect(bundle.contentHash).toBe(CONTENT_HASH)
    expect(bundle.battle?.seed).toBe(42)
    expect(bundle.battle?.steps).toHaveLength(1)
    expect(bundle.lastError?.payload).toMatchObject({ message: expect.stringContaining('[redacted]') })
    const text = debugBundleText()
    expect(text).not.toMatch(/user@example\.com/)
    expect(text).not.toMatch(/"yen"/)
    expect(text).not.toMatch(/userAgent/)
  })

  it('replays a crash bundle seed and action log through the engine', () => {
    const opening = createBattle({
      partyIds: ['joker', 'skull', 'panther', 'mona'],
      enemyIds: ['slime'],
      seed: 42,
      difficulty: 'normal',
    })
    const target = opening.enemies[0].uid
    const next = applyAction(opening, { type: 'attack', targetUid: target }).state
    setDebugContext({
      battle: {
        seed: 42,
        partyIds: ['joker', 'skull', 'panther', 'mona'],
        enemyIds: ['slime'],
        difficulty: 'normal',
        steps: [{ kind: 'action', action: { type: 'attack', targetUid: target } }],
        stateHash: hashState(next),
        contentVersion: CONTENT_VERSION,
      },
    })
    const slice = buildDebugBundle().battle!
    let battle = createBattle({
      partyIds: slice.partyIds,
      enemyIds: slice.enemyIds,
      seed: slice.seed,
      difficulty: slice.difficulty as 'normal',
    })
    const step = slice.steps[0] as { kind: 'action'; action: { type: 'attack'; targetUid: string } }
    battle = applyAction(battle, step.action).state
    expect(hashState(battle)).toBe(slice.stateHash)
  })

  it('maps fps to buckets', () => {
    expect(fpsBucket(12)).toBe('0-20')
    expect(fpsBucket(24)).toBe('20-30')
    expect(fpsBucket(40)).toBe('30-45')
    expect(fpsBucket(59)).toBe('45-60')
    expect(fpsBucket(120)).toBe('60+')
  })
})
