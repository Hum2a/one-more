/**
 * Golden seed.
 *
 * Same seed + same action list must produce the same event log and the same
 * hashState. The expected log and hash are committed in src/engine/golden/seed-42.json.
 *
 * If a rule change is intentional, regenerate and review the diff:
 *   UPDATE_GOLDEN=1 npm run test -- scripts/engine-golden.test.mjs
 * Commit the updated JSON with the rule change. A surprise diff means the
 * rules moved without a decision to accept the new log.
 */
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { applyAction, createBattle, deserialize, hashState, performEnemyTurn, serialize } from '../src/engine/index.ts'
import { sha256Hex } from '../src/engine/serialize.ts'

const goldenPath = new URL('../src/engine/golden/seed-42.json', import.meta.url)

const setup = {
  partyIds: ['joker', 'skull', 'panther', 'mona'],
  enemyIds: ['slime', 'jack-frost'],
  seed: 42,
  difficulty: 'normal',
}

const actions = [
  { type: 'attack', targetUid: 'enemy-slime-0' },
  { type: 'skill', skillId: 'eiha', targetUid: 'enemy-slime-0' },
  { type: 'guard' },
  { type: 'gun', targetUid: 'enemy-jack-frost-1' },
  { type: 'item', itemId: 'medicine', targetUid: 'party-joker-0' },
  { type: 'attack', targetUid: 'enemy-jack-frost-1' },
  { type: 'skill', skillId: 'eiha', targetUid: 'enemy-slime-0' },
  { type: 'guard' },
]

function replay() {
  let state = createBattle(setup)
  const events = []
  const record = (list) => {
    for (const event of list) events.push(`${event.kind}:${event.text}`)
  }
  for (const action of actions) {
    let spins = 0
    while (state.phase === 'enemy') {
      if (++spins > 30) throw new Error('enemy turns did not return to the party')
      const turn = performEnemyTurn(state)
      state = turn.state
      record(turn.events)
    }
    if (state.phase !== 'player' && state.phase !== 'holdup') break
    const result = applyAction(state, action)
    state = result.state
    record(result.events)
  }
  return { state, events }
}

describe('deterministic battle state', () => {
  it('hashes the canonical JSON with SHA-256', () => {
    const text = 'abc'
    expect(sha256Hex(text)).toBe(createHash('sha256').update(text).digest('hex'))
  })

  it('gives the same battle id and state hash to the same seed and actions', () => {
    const first = replay()
    const second = replay()
    expect(first.state.battleId).toBe(second.state.battleId)
    expect(first.state.battleId).toBe('42-normal-joker.skull.panther.mona-slime.jack-frost')
    expect(first.state.schemaVersion).toBe(1)
    expect(first.state.contentVersion).toBe('roster-1')
    expect(hashState(first.state)).toBe(hashState(second.state))
    expect(first.events).toEqual(second.events)

    const named = createBattle({ ...setup, id: 'caller-id' })
    expect(named.battleId).toBe('caller-id')
  })

  it('round-trips through JSON and stays a valid battle', () => {
    const { state } = replay()
    const raw = serialize(state)
    const restored = deserialize(raw)
    expect(hashState(restored)).toBe(hashState(state))
    expect(JSON.parse(JSON.stringify(restored))).toEqual(JSON.parse(raw))
    if (restored.phase === 'player' || restored.phase === 'holdup') {
      const fromMemory = applyAction(state, { type: 'guard' })
      const fromJson = applyAction(restored, { type: 'guard' })
      expect(hashState(fromJson.state)).toBe(hashState(fromMemory.state))
    }
    expect(() => deserialize(JSON.stringify({ ...state, schemaVersion: 999 }))).toThrow(/schemaVersion/)
  })

  it('matches the committed golden seed', () => {
    const { state, events } = replay()
    const actual = {
      ...setup,
      actions,
      battleId: state.battleId,
      events,
      finalHash: hashState(state),
    }
    if (process.env.UPDATE_GOLDEN === '1') {
      mkdirSync(new URL('../src/engine/golden/', import.meta.url), { recursive: true })
      writeFileSync(goldenPath, `${JSON.stringify(actual, null, 2)}\n`)
    }
    const expected = JSON.parse(readFileSync(goldenPath, 'utf8'))
    expect(actual).toEqual(expected)
  })
})
