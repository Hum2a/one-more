import { CONTENT_VERSION } from '../game/data'
import { applyBestiary, type Bestiary } from './bestiary'
import {
  applyAction, createBattle, hashState, performEnemyTurn, SCHEMA_VERSION,
  type Action, type BattleEvent, type BattleState, type CreateOptions, type Difficulty,
} from '../engine'

/** Typed log groups. Every engine event kind maps to exactly one. */
export type LogCategory = 'damage' | 'status' | 'turn' | 'pass' | 'negotiation'

export const LOG_CATEGORIES: readonly LogCategory[] = ['damage', 'status', 'turn', 'pass', 'negotiation']
export const CATEGORY_LABEL: Record<LogCategory, string> = {
  damage: 'Damage',
  status: 'Status',
  turn: 'Turn order',
  pass: 'Passes',
  negotiation: 'Negotiation',
}

const CATEGORY_BY_KIND: Record<BattleEvent['kind'], LogCategory> = {
  damage: 'damage', heal: 'damage', miss: 'damage', weak: 'damage', crit: 'damage', resist: 'damage', null: 'damage',
  drain: 'damage', repel: 'damage', down: 'damage', 'all-out': 'damage', showtime: 'damage', technical: 'damage', instant: 'damage',
  barrier: 'damage', counter: 'damage', gun: 'damage',
  buff: 'status', status: 'status', guard: 'status', item: 'status', charge: 'status', summon: 'status', switch: 'status',
  'one-more': 'pass', baton: 'pass',
  negotiate: 'negotiation',
  holdup: 'turn', info: 'turn', win: 'turn', lose: 'turn', escape: 'turn',
  telegraph: 'status', 'level-up': 'status', learn: 'status',
}

export function categoryOf(kind: BattleEvent['kind']): LogCategory {
  return CATEGORY_BY_KIND[kind]
}

export interface LogEntry {
  /** Position in the log, from 0. Stable and unique within one battle. */
  id: number
  round: number
  category: LogCategory
  kind: BattleEvent['kind']
  text: string
  actorUid?: string
  targetUid?: string
  amount?: number
  element?: BattleEvent['element']
  skillId?: string
}

/** What `createBattle` needs to rebuild the same battle. */
export interface BattleSetup {
  seed: number
  partyIds: string[]
  enemyIds: string[]
  difficulty: Difficulty
  difficultyRules?: CreateOptions['difficultyRules']
  jokerPersonaId?: string
  jokerStockIds?: string[]
  jokerSkillIds?: string[]
  loadouts?: CreateOptions['loadouts']
  personaXp?: CreateOptions['personaXp']
  thiefXp?: CreateOptions['thiefXp']
  compendium?: CreateOptions['compendium']
  items?: Record<string, number>
  carry?: CreateOptions['carry']
  recruited?: CreateOptions['recruited']
  bondRanks?: CreateOptions['bondRanks']
  bestiary?: Bestiary
}
export function createRecordedBattle(setup: BattleSetup): BattleState {
  const { bestiary, ...options } = structuredClone(setup)
  const battle = createBattle(options)
  return bestiary ? { ...battle, enemies: applyBestiary(battle.enemies, bestiary) } : battle
}

export type BattleStep = { kind: 'action'; action: Action } | { kind: 'enemy-turn' }

export interface BattleRecord {
  setup: BattleSetup
  steps: BattleStep[]
  entries: LogEntry[]
  checkpoints: { step: number; stateHash: string }[]
}

function entryFrom(id: number, round: number, event: BattleEvent): LogEntry {
  const entry: LogEntry = {
    id,
    round: event.round ?? round,
    category: categoryOf(event.kind),
    kind: event.kind,
    text: event.text,
  }
  if (event.actorUid) entry.actorUid = event.actorUid
  if (event.targetUid) entry.targetUid = event.targetUid
  if (event.amount != null) entry.amount = event.amount
  if (event.element) entry.element = event.element
  if (event.skillId) entry.skillId = event.skillId
  return entry
}

/** Entries for events, one per event, numbered after `existing`. */
export function entriesFromEvents(existing: readonly LogEntry[], events: readonly BattleEvent[], fallbackRound: number): LogEntry[] {
  return events.map((event, i) => entryFrom(existing.length + i, fallbackRound, event))
}

/**
 * `createBattle` does not return its opening events, so the lines it leaves in
 * `battle.log` seed the structured log as turn-order entries.
 */
export function openingEntries(battle: BattleState): LogEntry[] {
  return battle.log.map((text, id) => ({ id, round: battle.round, category: 'turn' as const, kind: 'info' as const, text }))
}

export function startRecord(setup: BattleSetup, battle: BattleState): BattleRecord {
  return { setup: structuredClone(setup), steps: [], entries: openingEntries(battle), checkpoints: [{ step: 0, stateHash: hashState(battle) }] }
}

export function recordStep(record: BattleRecord, step: BattleStep, events: readonly BattleEvent[], roundBefore: number, battleAfter?: BattleState): BattleRecord {
  return {
    setup: record.setup,
    steps: [...record.steps, step],
    entries: [...record.entries, ...entriesFromEvents(record.entries, events, roundBefore)],
    checkpoints: battleAfter && (record.steps.length + 1) % 5 === 0
      ? [...record.checkpoints, { step: record.steps.length + 1, stateHash: hashState(battleAfter) }]
      : record.checkpoints,
  }
}

export interface LogFilter {
  categories?: ReadonlySet<LogCategory>
  /** Entries where this unit acted or was the target. */
  unitUid?: string | null
  query?: string
}

export function filterEntries(entries: readonly LogEntry[], filter: LogFilter): LogEntry[] {
  const query = filter.query?.trim().toLowerCase() ?? ''
  const { categories, unitUid } = filter
  if (!categories && !unitUid && !query) return entries.slice()
  return entries.filter((entry) => {
    if (categories && !categories.has(entry.category)) return false
    if (unitUid && entry.actorUid !== unitUid && entry.targetUid !== unitUid) return false
    if (query && !entry.text.toLowerCase().includes(query)) return false
    return true
  })
}

export interface RoundGroup {
  round: number
  entries: LogEntry[]
}

/** Group by round in order of first appearance. Entries keep their order. */
export function groupByRound(entries: readonly LogEntry[]): RoundGroup[] {
  const groups: RoundGroup[] = []
  for (const entry of entries) {
    const last = groups[groups.length - 1]
    if (last && last.round === entry.round) last.entries.push(entry)
    else groups.push({ round: entry.round, entries: [entry] })
  }
  return groups
}

export const LOG_FORMAT = 'one-more.battle-log'
export const LOG_FORMAT_VERSION = 1

export interface LogExport {
  format: typeof LOG_FORMAT
  version: typeof LOG_FORMAT_VERSION
  contentVersion: string
  schemaVersion: number
  setup: BattleSetup
  steps: BattleStep[]
  entries: LogEntry[]
  /** Where the battle stood at export time. Replay must land on the same hash. */
  result: { round: number; phase: BattleState['phase']; stateHash: string }
}

export function exportLog(record: BattleRecord, battle: BattleState): LogExport {
  return {
    format: LOG_FORMAT,
    version: LOG_FORMAT_VERSION,
    contentVersion: battle.contentVersion || CONTENT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    setup: record.setup,
    steps: record.steps,
    entries: record.entries,
    result: { round: battle.round, phase: battle.phase, stateHash: hashState(battle) },
  }
}

export function exportJson(record: BattleRecord, battle: BattleState): string {
  return JSON.stringify(exportLog(record, battle), null, 2)
}

export function exportText(record: BattleRecord, battle: BattleState, entries: readonly LogEntry[] = record.entries): string {
  const { setup } = record
  const head = [
    `One More! battle log (content ${battle.contentVersion || CONTENT_VERSION})`,
    `seed ${setup.seed} · ${setup.difficulty} · party ${setup.partyIds.join(', ')} · enemies ${setup.enemyIds.join(', ')}`,
    `actions: ${record.steps.map((step) => (step.kind === 'enemy-turn' ? 'enemy' : step.action.type)).join(' > ') || 'none'}`,
    '',
  ]
  return [...head, ...entries.map((entry) => `R${entry.round} [${CATEGORY_LABEL[entry.category]}] ${entry.text}`)].join('\n')
}

export class LogImportError extends Error {}

export interface ReplayResult {
  battle: BattleState
  entries: LogEntry[]
  /** True when the rebuilt entries and final state hash equal the export. */
  matches: boolean
}

export function parseLog(text: string): LogExport {
  let value: unknown
  try { value = JSON.parse(text) } catch { throw new LogImportError('That is not JSON.') }
  const doc = value as Partial<LogExport> | null
  if (!doc || doc.format !== LOG_FORMAT) throw new LogImportError('Not a One More! battle log.')
  if (doc.version !== LOG_FORMAT_VERSION) throw new LogImportError(`Unsupported log version ${String(doc.version)}.`)
  if (!doc.setup || !Array.isArray(doc.steps) || !Array.isArray(doc.entries) || !doc.result) throw new LogImportError('The log is missing fields.')
  return doc as LogExport
}

/** Rebuild a battle from an export with the engine. Reproduces a bug report locally. */
export function replayLog(doc: LogExport): ReplayResult {
  const { setup } = doc
  let battle = createRecordedBattle(setup)
  let record = startRecord(setup, battle)
  for (const step of doc.steps) {
    const roundBefore = battle.round
    const result = step.kind === 'enemy-turn' ? performEnemyTurn(battle) : applyAction(battle, step.action)
    battle = result.state
    record = recordStep(record, step, result.events, roundBefore)
  }
  const matches = hashState(battle) === doc.result.stateHash
    && JSON.stringify(record.entries) === JSON.stringify(doc.entries)
  return { battle, entries: record.entries, matches }
}
