import { describe, expect, it } from 'vitest'
import { applyAction, createBattle, hashState, performEnemyTurn, choosePartyAction } from '../engine'
import { EQUIPMENT } from '../game/data'
import { createRecordedBattle, startRecord, recordStep, replayLog, exportLog, type BattleSetup } from './battleLog'
import { makeSoloReplay, replaySolo, parseSoloReplay, encodeSoloReplay, SOLO_REPLAY_MAX_STEPS, type SoloReplay } from './soloReplay'
import { addSoloReplay, readSoloLibrary, type ReplayStorage } from './soloReplayLibrary'
import { initialSession, sessionReducer } from '../ui/sessionReducer'

const setup: BattleSetup = { seed: 42, partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime', 'jack-frost', 'mothman'], difficulty: 'easy' }
function play(config = setup, count = 100) {
  let battle = createRecordedBattle(config)
  let record = startRecord(config, battle)
  const expected: string[] = [hashState(battle)]
  for (let n = 0; n < count && !['won','lost','escaped'].includes(battle.phase); n++) {
    const before = battle.round
    if (battle.phase === 'enemy') {
      const result = performEnemyTurn(battle)
      battle = result.state
      record = recordStep(record, { kind: 'enemy-turn' }, result.events, before, battle)
    } else {
      const action = choosePartyAction(battle) ?? { type: 'guard' as const }
      const result = applyAction(battle, action)
      battle = result.state
      record = recordStep(record, { kind: 'action', action }, result.events, before, battle)
    }
    expected.push(hashState(battle))
  }
  return { battle, record, expected }
}
function fixture(): SoloReplay {
  const { battle, record } = play()
  const replay = makeSoloReplay(record, battle, 100)
  if (!replay) throw new Error('record could not create replay')
  return replay
}
describe('solo replay integrity', () => {
  it('reconstructs a complete battle with real engine and matches every checkpoint and event', () => {
    const { battle, record, expected } = play()
    const replay = makeSoloReplay(record, battle, 100)!
    expect(replay.result.phase).toBe('won')
    expect(replay.checkpoints.length).toBeGreaterThan(2)
    expect(replay.steps.some((step) => step.kind === 'enemy-turn')).toBe(true)
    const decoded = parseSoloReplay(encodeSoloReplay(replay))
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) throw new Error(decoded.notice)
    const result = replaySolo(decoded.replay)
    expect(result.ok).toBe(true)
    if (!result.ok) throw new Error(result.notice)
    expect(result.frames.map((frame) => hashState(frame.battle))).toEqual(expected)
    expect(result.frames.slice(1).flatMap((frame) => frame.events).map((e) => e.text)).toEqual(record.entries.slice(result.frames[0]!.battle.log.length).map((entry) => entry.text))
  })
  it('captures actual reducer equipment, progression and remembered weaknesses', () => {
    const base = initialSession()
    const previous = createBattle(setup)
    const gear = EQUIPMENT.find((item) => item.slot === 'melee')!
    base.wallet.loadouts = { joker: { melee: gear.id } }
    base.personaXp = structuredClone(previous.personaXp)
    base.thiefXp = structuredClone(previous.thiefXp)
    base.compendium = ['slime']
    base.bestiary = { slime: { fire: 'weak' } }
    const begun = sessionReducer(base, { type: 'start-battle', seed: 42, mode: 'quick', wave: 1 }).state
    const state = begun.battle!
    const progressed = sessionReducer(begun, state.phase === 'enemy' ? { type: 'enemy-turn' } : { type: 'apply', action: { type: 'guard' } }).state
    expect(progressed.record!.setup.loadouts?.joker?.melee).toBe(gear.id)
    expect(progressed.record!.setup.compendium).toEqual(['slime'])
    expect(replayLog(exportLog(progressed.record!, progressed.battle!)).matches).toBe(true)
    const replay = makeSoloReplay(progressed.record!, progressed.battle!)!
    expect(replay).not.toBeNull()
    expect(replaySolo(replay).ok).toBe(true)
  })
  it('preserves custom difficulty, Wild Card setup and bond rank across a real replay', () => {
    const base = initialSession()
    base.difficulty = 'merciless'
    base.difficultyRules = { enemyScale: 0.8, modifiers: ['no-items'], escape: 'disabled' }
    base.jokerPersonaId = 'arsene'
    base.jokerStockIds = ['arsene']
    base.bonds = { joker: 100 }
    const begun = sessionReducer(base, { type: 'start-battle', seed: 42, mode: 'quick', wave: 1 }).state
    const progressed = sessionReducer(begun, begun.battle!.phase === 'enemy' ? { type: 'enemy-turn' } : { type: 'apply', action: { type: 'guard' } }).state
    const replay = makeSoloReplay(progressed.record!, progressed.battle!)
    expect(replay).not.toBeNull()
    expect(replay?.setup).toMatchObject({ difficulty: 'merciless', jokerPersonaId: 'arsene', jokerStockIds: ['arsene'], difficultyRules: { modifiers: ['no-items'] }, bondRanks: { joker: expect.any(Number) } })
    expect(replaySolo(replay!).ok).toBe(true)
    expect(parseSoloReplay(JSON.stringify({ ...replay, setup: { ...replay!.setup, bondRanks: { joker: 99 } } })).ok).toBe(false)
  })
  it('rejects tampered hashes, unsupported versions, malformed steps and overlarge input', () => {
    const replay = fixture()
    expect(replaySolo({ ...replay, result: { ...replay.result, stateHash: 'a'.repeat(64) } }).ok).toBe(false)
    expect(replaySolo({ ...replay, checkpoints: replay.checkpoints.map((c, i) => i === 0 ? { ...c, stateHash: 'b'.repeat(64) } : c) }).ok).toBe(false)
    for (const version of [{ contentVersion: 'older' }, { contentHash: 'bad' }, { schemaVersion: 999 }, { version: 2 }]) {
      expect(parseSoloReplay(JSON.stringify({ ...replay, ...version }))).toMatchObject({ ok: false, notice: expect.stringMatching(/version|format/i) })
    }
    expect(parseSoloReplay(JSON.stringify({ ...replay, steps: [{ kind: 'action', action: { type: 'guard', hp: 999 } }] })).ok).toBe(false)
    expect(parseSoloReplay(JSON.stringify({ ...replay, setup: { ...replay.setup, items: { '\u0063onstructor': 1 } } })).ok).toBe(false)
    expect(parseSoloReplay(JSON.stringify({ ...replay, steps: Array.from({ length: SOLO_REPLAY_MAX_STEPS + 1 }, () => ({ kind: 'enemy-turn' })) })).ok).toBe(false)
    expect(parseSoloReplay('x'.repeat(1_000_001)).ok).toBe(false)
  })
  it('keeps bounded local history, dedupes, preserves older version notices and exports data only', () => {
    const records = new Map<string, string>()
    const storage: ReplayStorage = { getItem: (key) => records.get(key) ?? null, setItem: (key, value) => { records.set(key, value) } }
    const replay = fixture()
    const incompatible = { ...replay, contentVersion: 'old-build' }
    storage.setItem('one-more:solo-replays-v1', JSON.stringify([incompatible]))
    expect(readSoloLibrary(storage)[0]?.notice).toContain('different content')
    expect(addSoloReplay(storage, replay)).toBe(true)
    expect(addSoloReplay(storage, replay)).toBe(true)
    const library = readSoloLibrary(storage)
    expect(library).toHaveLength(2)
    expect(library[0]?.replay?.result).toEqual(replay.result)
    expect(library[1]?.notice).toContain('different content')
    expect(library.map((entry) => entry.raw).join('')).not.toMatch(/data:image|base64|\.mp3|\.png/i)
  })
})
