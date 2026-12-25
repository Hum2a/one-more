import { describe, expect, it } from 'vitest'
import { applyAction, createBattle, living, performEnemyTurn, type BattleEvent, type BattleState } from '../engine'
import {
  CATEGORY_LABEL, LOG_CATEGORIES, LogImportError, categoryOf, entriesFromEvents, exportJson, exportText, filterEntries,
  groupByRound, parseLog, recordStep, replayLog, startRecord, type BattleRecord, type BattleSetup, type LogEntry,
} from './battleLog'

const setup: BattleSetup = {
  seed: 42, partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime', 'jack-frost', 'mothman'], difficulty: 'normal',
}

/** Play a whole battle through the same step/record path the session uses. */
function play(maxSteps = 80): { battle: BattleState; record: BattleRecord; events: BattleEvent[]; opening: BattleState } {
  const opening = createBattle({ ...setup })
  let battle = opening
  let record = startRecord(setup, battle)
  const events: BattleEvent[] = []
  for (let i = 0; i < maxSteps && !['won', 'lost', 'escaped'].includes(battle.phase); i++) {
    const before = battle.round
    let result
    if (battle.phase === 'enemy') {
      result = performEnemyTurn(battle)
      record = recordStep(record, { kind: 'enemy-turn' }, result.events, before)
    } else {
      const action = battle.phase === 'holdup'
        ? { type: 'all-out' as const }
        : { type: 'attack' as const, targetUid: living(battle.enemies)[0].uid }
      result = applyAction(battle, action)
      record = recordStep(record, { kind: 'action', action }, result.events, before)
    }
    battle = result.state
    events.push(...result.events)
  }
  return { battle, record, events, opening }
}

describe('structured battle log', () => {
  it('matches the engine events one-to-one', () => {
    const { battle, record, events, opening } = play()
    expect(events.length).toBeGreaterThan(5)
    expect(record.entries).toHaveLength(opening.log.length + events.length)
    expect(record.entries.slice(opening.log.length).map((e) => e.text)).toEqual(events.map((e) => e.text))
    expect(record.entries.slice(opening.log.length).map((e) => e.kind)).toEqual(events.map((e) => e.kind))
    expect(record.entries.map((e) => e.id)).toEqual(record.entries.map((_, i) => i))
    // The engine keeps the last 40 lines as text; the structured log is the same sequence.
    expect(record.entries.slice(-battle.log.length).map((e) => e.text)).toEqual(battle.log)
  })

  it('stamps rounds from the engine and never goes backwards', () => {
    const { record, battle } = play()
    const rounds = record.entries.map((e) => e.round)
    expect(rounds).toEqual([...rounds].sort((a, b) => a - b))
    expect(rounds[0]).toBe(1)
    expect(rounds[rounds.length - 1]).toBeLessThanOrEqual(battle.round)
  })

  it('assigns every event kind a category', () => {
    const kinds: BattleEvent['kind'][] = ['damage', 'heal', 'miss', 'weak', 'crit', 'resist', 'null', 'drain', 'repel', 'down', 'one-more', 'baton', 'holdup', 'all-out', 'showtime', 'buff', 'status', 'guard', 'item', 'info', 'win', 'lose', 'technical', 'negotiate', 'charge', 'summon', 'switch', 'escape', 'instant', 'barrier', 'counter', 'gun']
    for (const kind of kinds) expect(LOG_CATEGORIES).toContain(categoryOf(kind))
    expect(categoryOf('baton')).toBe('pass')
    expect(categoryOf('negotiate')).toBe('negotiation')
    expect(categoryOf('status')).toBe('status')
    expect(Object.keys(CATEGORY_LABEL)).toHaveLength(LOG_CATEGORIES.length)
  })

  it('filters by category, unit and text, and groups by round', () => {
    const { record } = play()
    const all = record.entries
    const damage = filterEntries(all, { categories: new Set(['damage']) })
    expect(damage.length).toBeGreaterThan(0)
    expect(damage.every((e) => e.category === 'damage')).toBe(true)
    const uid = all.find((e) => e.actorUid)?.actorUid as string
    const unit = filterEntries(all, { unitUid: uid })
    expect(unit.length).toBeGreaterThan(0)
    expect(unit.every((e) => e.actorUid === uid || e.targetUid === uid)).toBe(true)
    expect(filterEntries(all, { query: 'VICTORY' }).every((e) => /victory/i.test(e.text))).toBe(true)
    expect(filterEntries(all, {})).toEqual(all)
    const groups = groupByRound(all)
    expect(groups.flatMap((g) => g.entries)).toEqual(all)
    expect(new Set(groups.map((g) => g.round)).size).toBe(groups.length)
  })

  it('exports seed, content version and actions, and replays to the same result', () => {
    const { battle, record } = play()
    const text = exportJson(record, battle)
    const doc = parseLog(text)
    expect(doc.setup.seed).toBe(42)
    expect(doc.contentVersion).toBe(battle.contentVersion)
    expect(doc.steps.some((s) => s.kind === 'action')).toBe(true)
    const replay = replayLog(doc)
    expect(replay.matches).toBe(true)
    expect(replay.entries).toEqual(record.entries)
    expect(exportText(record, battle)).toContain('seed 42')
  })

  it('detects a tampered export', () => {
    const { battle, record } = play()
    const doc = parseLog(exportJson(record, battle))
    doc.steps = doc.steps.slice(0, -1)
    expect(replayLog(doc).matches).toBe(false)
    expect(() => parseLog('nope')).toThrow(LogImportError)
    expect(() => parseLog('{"format":"other"}')).toThrow(LogImportError)
  })

  it('stays fast over thousands of entries', () => {
    const base: LogEntry = { id: 0, round: 1, category: 'damage', kind: 'damage', text: 'Joker hits Slime for 12.', actorUid: 'a', targetUid: 'b' }
    const entries = Array.from({ length: 5000 }, (_, i) => ({ ...base, id: i, round: 1 + Math.floor(i / 50) }))
    const started = performance.now()
    const filtered = filterEntries(entries, { categories: new Set(['damage']), unitUid: 'a', query: 'slime' })
    const groups = groupByRound(filtered)
    expect(groups).toHaveLength(100)
    expect(performance.now() - started).toBeLessThan(200)
    expect(entriesFromEvents(entries, [{ kind: 'info', text: 'x' }], 3)[0]).toMatchObject({ id: 5000, round: 3 })
  })
})

it('replays an enabled bond party with the exact ranked setup', () => {
  const ranked = { ...setup, bondRanks: { joker: 10, skull: 7 } }
  const battle = createBattle(ranked)
  const record = startRecord(ranked, battle)
  const replay = replayLog(parseLog(exportJson(record, battle)))
  expect(replay.matches).toBe(true)
  expect(replay.battle.bondRanks).toEqual(ranked.bondRanks)
})
