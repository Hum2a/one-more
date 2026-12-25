import { CHALLENGE_MODIFIERS } from '../engine/difficulty'
import { SHOWTIMES } from '../game/showtime-data'
import { CONTENT_VERSION, CONTENT_HASH, PARTY_BY_ID, UNIT_BY_ID, ITEM_BY_ID, PERSONA_BY_ID, SKILLS, ELEMENT_LABEL } from '../game/data'
import { applyAction, performEnemyTurn, hashState, SCHEMA_VERSION, type BattleEvent, type BattleState } from '../engine'
import { createRecordedBattle, type BattleRecord, type BattleSetup, type BattleStep } from './battleLog'

export const SOLO_REPLAY_FORMAT = 'one-more.solo-replay'
export const SOLO_REPLAY_VERSION = 1
export const SOLO_REPLAY_MAX_BYTES = 1_000_000
export const SOLO_REPLAY_MAX_STEPS = 500
export const SOLO_REPLAY_LIMIT = 20
export interface SoloReplay {
  format: typeof SOLO_REPLAY_FORMAT
  version: typeof SOLO_REPLAY_VERSION
  contentVersion: string
  contentHash: string
  schemaVersion: number
  setup: BattleSetup
  steps: BattleStep[]
  checkpoints: { step: number; stateHash: string }[]
  result: { phase: BattleState['phase']; round: number; stateHash: string }
  recordedAtMs: number
}
export interface ReplayFrame { battle: BattleState; events: BattleEvent[] }
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const fields = (v: Record<string, unknown>, keys: string[]) => Object.keys(v).every((k) => keys.includes(k))
const integer = (v: unknown, min = 0, max = 1_000_000_000): v is number => typeof v === 'number' && Number.isSafeInteger(v) && min <= v && v <= max
const id = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_.:-]{1,128}$/.test(v) && !['__proto__', 'constructor', 'prototype'].includes(v)
const hash = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const known = (v: unknown, table: object) => id(v) && Object.hasOwn(table, v)
const ids = (v: unknown, test: (v: unknown) => boolean, max: number) => Array.isArray(v) && v.length <= max && v.every(test)
const map = (v: unknown, test: (k: string, value: unknown) => boolean, max = 512) => object(v) && Object.keys(v).length <= max && Object.entries(v).every(([k, value]) => id(k) && test(k, value))
const party = (v: unknown) => known(v, PARTY_BY_ID)
const enemy = (v: unknown) => known(v, UNIT_BY_ID) || party(v)
const persona = (v: unknown) => known(v, PERSONA_BY_ID) || enemy(v)
const skill = (v: unknown) => known(v, SKILLS)
const optional = (value: unknown, validate: (value: unknown) => boolean) => value === undefined || validate(value)

function validSetup(v: unknown): v is BattleSetup {
  if (!object(v) || !fields(v, ['seed', 'partyIds', 'enemyIds', 'difficulty', 'items', 'carry', 'recruited', 'loadouts', 'personaXp', 'thiefXp', 'compendium', 'bestiary', 'difficultyRules', 'jokerPersonaId', 'jokerStockIds', 'jokerSkillIds', 'bondRanks']) ||
    !integer(v.seed, 0, 0xffffffff) || !ids(v.partyIds, party, 4) || !(v.partyIds as string[]).length ||
    new Set(v.partyIds as string[]).size !== (v.partyIds as string[]).length || !ids(v.enemyIds, enemy, 8) ||
    !(v.enemyIds as string[]).length || !['story', 'easy', 'normal', 'hard', 'merciless'].includes(String(v.difficulty))) return false
  const inRange = (x: unknown, min: number, max: number) => typeof x === 'number' && Number.isFinite(x) && min <= x && x <= max
  return optional(v.difficultyRules, x => object(x) && fields(x, ['enemyScale','aggression','healingLimit','escape','modifiers']) && optional(x.enemyScale, n => inRange(n,0.5,2)) && optional(x.aggression,n => inRange(n,0,1)) && optional(x.healingLimit,n=>integer(n,0,10)) && optional(x.escape,n=>n==='normal'||n==='disabled') && ids(x.modifiers,m=>CHALLENGE_MODIFIERS.some(row=>row.id===m),3) && new Set(x.modifiers as string[]).size === (x.modifiers as string[]).length) &&
    optional(v.jokerPersonaId, persona) && optional(v.jokerStockIds,x=>ids(x,persona,9)) && optional(v.jokerSkillIds,x=>ids(x,skill,8)) && optional(v.bondRanks,x=>map(x,(key,value)=>party(key)&&integer(value,0,10))) &&
    optional(v.items, (x) => map(x, (key, value) => known(key, ITEM_BY_ID) && integer(value))) &&
    optional(v.carry, (x) => map(x, (key, value) => party(key) && object(value) && fields(value, ['hp', 'sp']) && integer(value.hp, 0) && integer(value.sp, 0))) &&
    optional(v.recruited, (x) => Array.isArray(x) && x.length <= 200 && x.every((r) => object(r) && fields(r, ['shadowId', 'shadowName', 'skillId', 'ownerDefId']) && enemy(r.shadowId) && typeof r.shadowName === 'string' && r.shadowName.length <= 100 && skill(r.skillId) && party(r.ownerDefId))) &&
    optional(v.loadouts, (x) => map(x, (key, value) => party(key) && object(value) && fields(value, ['melee', 'gun', 'armour', 'accessory']) && Object.values(value).every((item) => known(item, ITEM_BY_ID)))) &&
    optional(v.personaXp, (x) => map(x, (key, value) => persona(key) && object(value) && fields(value, ['id', 'level', 'xp', 'skills']) && value.id === key && integer(value.level, 1, 9999) && integer(value.xp) && ids(value.skills, skill, 64))) &&
    optional(v.thiefXp, (x) => map(x, (key, value) => party(key) && object(value) && fields(value, ['id', 'level', 'xp']) && value.id === key && integer(value.level, 1, 9999) && integer(value.xp))) &&
    optional(v.compendium, (x) => ids(x, persona, 512)) &&
    optional(v.bestiary, (x) => map(x, (key, value) => enemy(key) && object(value) && Object.entries(value).every(([k, a]) => Object.hasOwn(ELEMENT_LABEL, k) && ['weak', 'neutral', 'resist', 'null', 'drain', 'repel'].includes(String(a)))))
}
function validStep(v: unknown): v is BattleStep {
  if (!object(v)) return false
  if (v.kind === 'enemy-turn') return fields(v, ['kind'])
  if (v.kind !== 'action' || !fields(v, ['kind', 'action']) || !object(v.action)) return false
  const a = v.action
  switch (a.type) {
    case 'attack': case 'gun': case 'baton': case 'analyze': case 'down-shot': return fields(a, ['type', 'targetUid']) && id(a.targetUid)
    case 'skill': return fields(a, ['type', 'skillId', 'targetUid']) && skill(a.skillId) && optional(a.targetUid, id)
    case 'item': return fields(a, ['type', 'itemId', 'targetUid']) && known(a.itemId, ITEM_BY_ID) && id(a.targetUid)
    case 'switch': return fields(a, ['type', 'personaId']) && persona(a.personaId)
    case 'negotiate': return fields(a, ['type', 'demand', 'targetUid', 'answerId']) && ['money', 'item', 'recruit', 'group', 'talk'].includes(String(a.demand)) && id(a.targetUid) && optional(a.answerId, id)
    case 'showtime': return fields(a, ['type', 'pairId']) && SHOWTIMES.some(row => row.id === a.pairId)
    case 'learn-skill': return fields(a, ['type', 'forgetSkillId']) && optional(a.forgetSkillId, skill)
    case 'guard': case 'all-out': case 'spare': case 'escape': return fields(a, ['type'])
    default: return false
  }
}
function compatible(replay: Pick<SoloReplay, 'contentVersion' | 'contentHash' | 'schemaVersion'>): string | null {
  return replay.contentVersion === CONTENT_VERSION && replay.contentHash === CONTENT_HASH && replay.schemaVersion === SCHEMA_VERSION
    ? null : 'Replay was recorded with a different content or engine version. Open it in the matching game build; replaying here could change the outcome.'
}
function validReplay(v: unknown): v is SoloReplay {
  if (!object(v) || !fields(v, ['format', 'version', 'contentVersion', 'contentHash', 'schemaVersion', 'setup', 'steps', 'checkpoints', 'result', 'recordedAtMs']) ||
    v.format !== SOLO_REPLAY_FORMAT || v.version !== SOLO_REPLAY_VERSION || !id(v.contentVersion) || !id(v.contentHash) || !integer(v.schemaVersion, 1, 1000) ||
    !integer(v.recordedAtMs, 0, Number.MAX_SAFE_INTEGER) || !validSetup(v.setup) || !Array.isArray(v.steps) || v.steps.length > SOLO_REPLAY_MAX_STEPS || !v.steps.every(validStep) ||
    !Array.isArray(v.checkpoints) || !v.checkpoints.length || v.checkpoints.length > v.steps.length + 1 ||
    !object(v.result) || !fields(v.result, ['phase', 'round', 'stateHash']) || !['player', 'enemy', 'holdup', 'won', 'lost', 'escaped'].includes(String(v.result.phase)) ||
    !integer(v.result.round, 1, SOLO_REPLAY_MAX_STEPS + 1) || !hash(v.result.stateHash)) return false
  let previous = -1
  for (const cp of v.checkpoints) {
    if (!object(cp) || !fields(cp, ['step', 'stateHash']) || !integer(cp.step, 0, v.steps.length) || cp.step <= previous || !hash(cp.stateHash)) return false
    previous = cp.step
  }
  return v.checkpoints[0].step === 0 && previous === v.steps.length
}
export function makeSoloReplay(record: BattleRecord, battle: BattleState, nowMs = Date.now()): SoloReplay | null {
  const result = { phase: battle.phase, round: battle.round, stateHash: hashState(battle) }
  if (!record.steps.length || record.steps.length > SOLO_REPLAY_MAX_STEPS) return null
  const replay: SoloReplay = {
    format: SOLO_REPLAY_FORMAT, version: SOLO_REPLAY_VERSION, contentVersion: battle.contentVersion,
    contentHash: CONTENT_HASH, schemaVersion: battle.schemaVersion, setup: structuredClone(record.setup),
    steps: structuredClone(record.steps), checkpoints: [...record.checkpoints.filter((cp) => cp.step !== record.steps.length), { step: record.steps.length, stateHash: result.stateHash }],
    result, recordedAtMs: nowMs,
  }
  return validReplay(replay) && encodeSoloReplay(replay).length <= SOLO_REPLAY_MAX_BYTES ? replay : null
}
export const encodeSoloReplay = (replay: SoloReplay): string => JSON.stringify(replay)
export function parseSoloReplay(raw: string): { ok: true; replay: SoloReplay } | { ok: false; notice: string } {
  if (raw.length > SOLO_REPLAY_MAX_BYTES || new TextEncoder().encode(raw).length > SOLO_REPLAY_MAX_BYTES) return { ok: false, notice: 'Replay file exceeds size limit.' }
  let value: unknown
  try { value = JSON.parse(raw) } catch { return { ok: false, notice: 'Replay is not valid JSON.' } }
  if (object(value) && value.format === SOLO_REPLAY_FORMAT) {
    if (value.version !== SOLO_REPLAY_VERSION) return { ok: false, notice: 'Unsupported solo replay format version.' }
    if (value.contentVersion !== CONTENT_VERSION || value.contentHash !== CONTENT_HASH || value.schemaVersion !== SCHEMA_VERSION) return { ok: false, notice: 'Replay was recorded with a different content or engine version. Open it in the matching game build.' }
  }
  return validReplay(value) ? { ok: true, replay: value } : { ok: false, notice: 'Replay has invalid fields or exceeds limits.' }
}
/** No imported state snapshots or events are trusted: rebuild all frames
 * with the current deterministic engine, verifying ordered checkpoints. */
export function replaySolo(replay: SoloReplay): { ok: true; frames: ReplayFrame[] } | { ok: false; notice: string } {
  if (!validReplay(replay)) return { ok: false, notice: 'Invalid replay structure.' }
  const mismatch = compatible(replay)
  if (mismatch) return { ok: false, notice: mismatch }
  try {
    let battle = createRecordedBattle(replay.setup)
    const byStep = new Map(replay.checkpoints.map((cp) => [cp.step, cp.stateHash]))
    if (hashState(battle) !== byStep.get(0)) return { ok: false, notice: 'Initial state checkpoint mismatch.' }
    const frames: ReplayFrame[] = [{ battle, events: [] }]
    for (let i = 0; i < replay.steps.length; i++) {
      const step = replay.steps[i]!
      if (step.kind === 'enemy-turn' && battle.phase !== 'enemy') return { ok: false, notice: 'Unexpected enemy turn.' }
      const next = step.kind === 'enemy-turn' ? performEnemyTurn(battle) : applyAction(battle, step.action)
      battle = next.state
      const check = byStep.get(i + 1)
      if (check && hashState(battle) !== check) return { ok: false, notice: 'Replay checkpoint mismatch.' }
      frames.push({ battle, events: next.events })
    }
    if (hashState(battle) !== replay.result.stateHash || battle.phase !== replay.result.phase || battle.round !== replay.result.round) return { ok: false, notice: 'Final replay result mismatch.' }
    return { ok: true, frames }
  } catch { return { ok: false, notice: 'Replay cannot be reconstructed with this build.' } }
}
