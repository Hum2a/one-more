/**
 * Pure, deterministic local hot-seat PvP state machine (MP 04 / #101).
 * Implements the ruleset in docs/design/pvp.md with strict handoff privacy
 * and zero React or DOM dependencies.
 */
import { CONTENT_HASH, CONTENT_VERSION, PARTY_BY_ID } from '../game/data'
import type { Affinity, Element } from '../game/schema'

function nextRand(state: number): { state: number; value: number } {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { state: next, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export type PlayerId = 'p1' | 'p2'
export type EndReason = 'ko' | 'forfeit' | 'afk' | 'round-limit'

export const HOTSEAT_MAX_ROUNDS = 20
export const HOTSEAT_ONE_MORE_CAP = 2
export const HOTSEAT_TURN_SECONDS = 45
export const HOTSEAT_BANK_SECONDS = 60
export const HOTSEAT_AFK_TIMEOUT_LIMIT = 2

export interface HotseatUnit {
  uid: string
  defId: string
  name: string
  accent: string
  glyph: string
  maxHp: number
  hp: number
  maxSp: number
  sp: number
  atk: number
  def: number
  agi: number
  element: Element
  affinities: Partial<Record<Element, Affinity>>
  down: boolean
  guarding: boolean
  /** Elements this unit cannot be knocked Down by until opposing round start. */
  knockdownImmunity: Element[]
}

export interface HotseatConfig {
  seed: number
  p1Team: string[]
  p2Team: string[]
  turnSeconds?: number
  bankSeconds?: number
  maxRounds?: number
}

export type HotseatAction =
  | { type: 'ready' }
  | { type: 'attack'; actorUid: string; targetUid: string }
  | { type: 'guard'; actorUid: string }
  | { type: 'all-out' }
  | { type: 'timeout' }
  | { type: 'forfeit' }

export interface HotseatLogEntry {
  version: number
  round: number
  player: PlayerId
  text: string
}

export interface HotseatState {
  battleId: string
  contentVersion: string
  contentHash: string
  seed: number
  rngState: number
  stateVersion: number
  round: number
  maxRounds: number
  turnSeconds: number
  activePlayer: PlayerId
  /** True during the pass-the-device privacy gate between players' turns. */
  handedOff: boolean
  oneMoreUsed: number
  units: Record<PlayerId, HotseatUnit[]>
  /** Which opponent element affinities each player has personally discovered. */
  revealed: Record<PlayerId, Record<string, Partial<Record<Element, Affinity | 'neutral'>>>>
  timeBankMs: Record<PlayerId, number>
  consecutiveTimeouts: Record<PlayerId, number>
  damageDealt: Record<PlayerId, number>
  winner: PlayerId | 'draw' | null
  reason: EndReason | null
  log: HotseatLogEntry[]
}

export interface RedactedHotseatUnit {
  uid: string
  defId: string
  name: string
  accent: string
  glyph: string
  maxHp: number
  hp: number
  down: boolean
  guarding: boolean
  affinities?: Partial<Record<Element, Affinity>>
  knownAffinities?: Partial<Record<Element, Affinity | 'neutral'>>
}

export interface RedactedHotseatView {
  battleId: string
  stateVersion: number
  round: number
  maxRounds: number
  activePlayer: PlayerId
  handedOff: boolean
  oneMoreUsed: number
  oneMoreRemaining: number
  canAllOut: boolean
  winner: PlayerId | 'draw' | null
  reason: EndReason | null
  viewer: PlayerId
  /** Hidden while handedOff is true so the incoming player cannot peek. */
  selfUnits: RedactedHotseatUnit[]
  opponentUnits: RedactedHotseatUnit[]
  timeBankMs: number
  turnSeconds: number
  lastLog: string | null
  /** Omitted during live play; revealed only once the match ends. */
  replaySeed?: number
}

const other = (p: PlayerId): PlayerId => (p === 'p1' ? 'p2' : 'p1')

const primaryElementFor = (skills: string[]): Element => {
  if (skills.some((s) => s.includes('agi'))) return 'fire'
  if (skills.some((s) => s.includes('bufu'))) return 'ice'
  if (skills.some((s) => s.includes('zio'))) return 'elec'
  if (skills.some((s) => s.includes('garu'))) return 'wind'
  if (skills.some((s) => s.includes('psi'))) return 'psy'
  if (skills.some((s) => s.includes('frei'))) return 'nuke'
  if (skills.some((s) => s.includes('kouha'))) return 'bless'
  if (skills.some((s) => s.includes('eiha'))) return 'curse'
  return 'phys'
}

function buildTeam(player: PlayerId, ids: string[]): HotseatUnit[] {
  if (ids.length < 1 || ids.length > 4) {
    throw new Error(`${player} team must have between 1 and 4 units`)
  }
  if (new Set(ids).size !== ids.length) {
    throw new Error(`${player} team cannot contain duplicate units`)
  }
  return ids.map((defId, idx) => {
    const def = PARTY_BY_ID[defId]
    if (!def) throw new Error(`Unknown party unit id: ${defId}`)
    return {
      uid: `${player}-${idx + 1}-${defId}`,
      defId,
      name: def.name,
      accent: def.accent,
      glyph: def.glyph,
      maxHp: def.hp,
      hp: def.hp,
      maxSp: def.sp,
      sp: def.sp,
      atk: def.stats.st + def.stats.ma,
      def: def.stats.en,
      agi: def.stats.ag,
      element: primaryElementFor(def.skills),
      affinities: { ...def.affinities },
      down: false,
      guarding: false,
      knockdownImmunity: [],
    }
  })
}

const livingUnits = (units: HotseatUnit[]) => units.filter((u) => u.hp > 0)

export function canAllOut(state: HotseatState, player: PlayerId = state.activePlayer): boolean {
  const foes = livingUnits(state.units[other(player)])
  return foes.length > 0 && foes.every((u) => u.down)
}

export function createHotseatMatch(config: HotseatConfig): HotseatState {
  const p1 = buildTeam('p1', config.p1Team)
  const p2 = buildTeam('p2', config.p2Team)
  const roll = nextRand(config.seed >>> 0)
  const first: PlayerId = roll.value < 0.5 ? 'p1' : 'p2'
  const bankMs = (config.bankSeconds ?? HOTSEAT_BANK_SECONDS) * 1000
  return {
    battleId: `hotseat-${config.seed >>> 0}`,
    contentVersion: CONTENT_VERSION,
    contentHash: CONTENT_HASH,
    seed: config.seed >>> 0,
    rngState: roll.state,
    stateVersion: 0,
    round: 1,
    maxRounds: config.maxRounds ?? HOTSEAT_MAX_ROUNDS,
    turnSeconds: config.turnSeconds ?? HOTSEAT_TURN_SECONDS,
    activePlayer: first,
    handedOff: true,
    oneMoreUsed: 0,
    units: { p1, p2 },
    revealed: { p1: {}, p2: {} },
    timeBankMs: { p1: bankMs, p2: bankMs },
    consecutiveTimeouts: { p1: 0, p2: 0 },
    damageDealt: { p1: 0, p2: 0 },
    winner: null,
    reason: null,
    log: [{ version: 0, round: 1, player: first, text: `${first.toUpperCase()} goes first.` }],
  }
}

function resolveRoundLimitWinner(state: HotseatState): PlayerId | 'draw' {
  const p1Alive = livingUnits(state.units.p1)
  const p2Alive = livingUnits(state.units.p2)
  if (p1Alive.length !== p2Alive.length) return p1Alive.length > p2Alive.length ? 'p1' : 'p2'
  const p1Pct = p1Alive.reduce((s, u) => s + u.hp / u.maxHp, 0)
  const p2Pct = p2Alive.reduce((s, u) => s + u.hp / u.maxHp, 0)
  if (Math.abs(p1Pct - p2Pct) > 0.0001) return p1Pct > p2Pct ? 'p1' : 'p2'
  if (state.damageDealt.p1 !== state.damageDealt.p2) {
    return state.damageDealt.p1 > state.damageDealt.p2 ? 'p1' : 'p2'
  }
  return 'draw'
}

function advanceTurn(next: HotseatState): HotseatState {
  const prev = next.activePlayer
  const upcoming = other(prev)
  next.activePlayer = upcoming
  next.oneMoreUsed = 0
  next.handedOff = true
  // Stand up units belonging to the incoming player and clear their guard.
  for (const unit of next.units[upcoming]) {
    if (unit.hp > 0) {
      unit.guarding = false
      if (unit.down) {
        unit.down = false
      }
    }
  }
  // Increment round when control returns to p1.
  if (upcoming === 'p1') {
    next.round += 1
    if (next.round > next.maxRounds) {
      next.winner = resolveRoundLimitWinner(next)
      next.reason = 'round-limit'
      next.handedOff = false
      next.log.push({ version: next.stateVersion, round: next.maxRounds, player: upcoming, text: `Round limit reached: ${next.winner}.` })
    }
  }
  return next
}

function cloneState(state: HotseatState): HotseatState {
  return {
    ...state,
    units: {
      p1: state.units.p1.map((u) => ({ ...u, affinities: { ...u.affinities }, knockdownImmunity: [...u.knockdownImmunity] })),
      p2: state.units.p2.map((u) => ({ ...u, affinities: { ...u.affinities }, knockdownImmunity: [...u.knockdownImmunity] })),
    },
    revealed: {
      p1: Object.fromEntries(Object.entries(state.revealed.p1).map(([k, v]) => [k, { ...v }])),
      p2: Object.fromEntries(Object.entries(state.revealed.p2).map(([k, v]) => [k, { ...v }])),
    },
    timeBankMs: { ...state.timeBankMs },
    consecutiveTimeouts: { ...state.consecutiveTimeouts },
    damageDealt: { ...state.damageDealt },
    log: [...state.log],
  }
}

export function applyHotseatAction(state: HotseatState, action: HotseatAction): HotseatState {
  if (state.winner !== null) return state
  const next = cloneState(state)
  const actorSide = next.activePlayer
  const foeSide = other(actorSide)

  if (action.type === 'ready') {
    if (!next.handedOff) return state
    next.handedOff = false
    next.stateVersion += 1
    return next
  }

  if (action.type === 'forfeit') {
    next.winner = foeSide
    next.reason = 'forfeit'
    next.handedOff = false
    next.stateVersion += 1
    next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `${actorSide.toUpperCase()} forfeited.` })
    return next
  }

  if (action.type === 'timeout') {
    next.consecutiveTimeouts[actorSide] += 1
    next.stateVersion += 1
    if (next.consecutiveTimeouts[actorSide] >= HOTSEAT_AFK_TIMEOUT_LIMIT) {
      next.winner = foeSide
      next.reason = 'afk'
      next.handedOff = false
      next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `${actorSide.toUpperCase()} timed out twice and forfeited.` })
      return next
    }
    const firstAlive = livingUnits(next.units[actorSide])[0]
    if (firstAlive) firstAlive.guarding = true
    next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `${actorSide.toUpperCase()} timed out and guarded.` })
    return advanceTurn(next)
  }

  if (next.handedOff) return state
  next.consecutiveTimeouts[actorSide] = 0

  if (action.type === 'guard') {
    const actor = next.units[actorSide].find((u) => u.uid === action.actorUid && u.hp > 0)
    if (!actor) return state
    actor.guarding = true
    next.stateVersion += 1
    next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `${actor.name} guards.` })
    return advanceTurn(next)
  }

  if (action.type === 'all-out') {
    if (!canAllOut(next, actorSide)) return state
    const foes = livingUnits(next.units[foeSide])
    const power = 26 + next.round * 2
    for (const foe of foes) {
      const dmg = Math.max(8, Math.round(power * (foe.guarding ? 0.6 : 1)))
      foe.hp = Math.max(0, foe.hp - dmg)
      foe.down = false
      foe.knockdownImmunity = ['phys', 'fire', 'ice', 'elec', 'wind', 'psy', 'nuke', 'bless', 'curse']
      next.damageDealt[actorSide] += dmg
    }
    next.stateVersion += 1
    next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `${actorSide.toUpperCase()} triggers an All-Out Attack.` })
    if (livingUnits(next.units[foeSide]).length === 0) {
      next.winner = actorSide
      next.reason = 'ko'
      next.handedOff = false
      return next
    }
    return advanceTurn(next)
  }

  if (action.type === 'attack') {
    const actor = next.units[actorSide].find((u) => u.uid === action.actorUid && u.hp > 0)
    const target = next.units[foeSide].find((u) => u.uid === action.targetUid && u.hp > 0)
    if (!actor || !target) return state

    const affinity = target.affinities[actor.element]
    next.revealed[actorSide][target.uid] = {
      ...next.revealed[actorSide][target.uid],
      [actor.element]: affinity ?? 'neutral',
    }

    const critRoll = nextRand(next.rngState)
    next.rngState = critRoll.state
    const suddenDeathMult = next.round >= 16 ? 1.2 : 1
    let mult = 1
    if (affinity === 'weak') mult = 1.5
    else if (affinity === 'resist') mult = 0.5
    else if (affinity === 'null') mult = 0
    const isCrit = affinity !== 'null' && critRoll.value < 0.12
    if (isCrit) mult *= 1.35

    const base = Math.max(10, Math.round(actor.atk * 1.15 - target.def * 0.45))
    const dmg = Math.max(0, Math.round(base * mult * suddenDeathMult * (target.guarding ? 0.55 : 1)))
    target.hp = Math.max(0, target.hp - dmg)
    next.damageDealt[actorSide] += dmg

    const canKnockDown =
      target.hp > 0 &&
      !target.down &&
      (affinity === 'weak' || isCrit) &&
      !target.knockdownImmunity.includes(actor.element)

    if (canKnockDown) {
      target.down = true
      target.knockdownImmunity.push(actor.element)
    }

    next.stateVersion += 1
    const tag = affinity === 'weak' ? ' (Weak)' : isCrit ? ' (Crit)' : affinity === 'resist' ? ' (Resist)' : affinity === 'null' ? ' (Null)' : ''
    next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `${actor.name} hits ${target.name} for ${dmg}${tag}.` })

    if (livingUnits(next.units[foeSide]).length === 0) {
      next.winner = actorSide
      next.reason = 'ko'
      next.handedOff = false
      return next
    }

    if (canKnockDown && next.oneMoreUsed < HOTSEAT_ONE_MORE_CAP) {
      next.oneMoreUsed += 1
      next.log.push({ version: next.stateVersion, round: next.round, player: actorSide, text: `One More (${next.oneMoreUsed}/${HOTSEAT_ONE_MORE_CAP}).` })
      return next
    }
    return advanceTurn(next)
  }

  return state
}

/** Projects state for one viewer, strictly hiding opponent secrets and handoff data. */
export function redactHotseatFor(state: HotseatState, viewer: PlayerId): RedactedHotseatView {
  const foe = other(viewer)
  const last = state.log[state.log.length - 1]
  if (state.handedOff && state.winner === null) {
    return {
      battleId: state.battleId,
      stateVersion: state.stateVersion,
      round: state.round,
      maxRounds: state.maxRounds,
      activePlayer: state.activePlayer,
      handedOff: true,
      oneMoreUsed: 0,
      oneMoreRemaining: 0,
      canAllOut: false,
      winner: null,
      reason: null,
      viewer,
      selfUnits: [],
      opponentUnits: [],
      timeBankMs: state.timeBankMs[viewer],
      turnSeconds: state.turnSeconds,
      lastLog: null,
    }
  }
  return {
    battleId: state.battleId,
    stateVersion: state.stateVersion,
    round: state.round,
    maxRounds: state.maxRounds,
    activePlayer: state.activePlayer,
    handedOff: state.handedOff,
    oneMoreUsed: state.oneMoreUsed,
    oneMoreRemaining: Math.max(0, HOTSEAT_ONE_MORE_CAP - state.oneMoreUsed),
    canAllOut: viewer === state.activePlayer && canAllOut(state, viewer),
    winner: state.winner,
    reason: state.reason,
    viewer,
    selfUnits: state.units[viewer].map((u) => ({
      uid: u.uid,
      defId: u.defId,
      name: u.name,
      accent: u.accent,
      glyph: u.glyph,
      maxHp: u.maxHp,
      hp: u.hp,
      down: u.down,
      guarding: u.guarding,
      affinities: { ...u.affinities },
    })),
    opponentUnits: state.units[foe].map((u) => ({
      uid: u.uid,
      defId: u.defId,
      name: u.name,
      accent: u.accent,
      glyph: u.glyph,
      maxHp: u.maxHp,
      hp: u.hp,
      down: u.down,
      guarding: u.guarding,
      knownAffinities: { ...state.revealed[viewer][u.uid] },
    })),
    timeBankMs: state.timeBankMs[viewer],
    turnSeconds: state.turnSeconds,
    lastLog: last ? last.text : null,
    ...(state.winner !== null ? { replaySeed: state.seed } : {}),
  }
}

/** Stable FNV-1a hex hash over canonical hot-seat state for replay verification (#29). */
export function hashHotseatState(state: HotseatState): string {
  const input = JSON.stringify(state)
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

/** Replays a full hot-seat match deterministically from its config and action log. */
export function replayHotseatMatch(config: HotseatConfig, actions: HotseatAction[]): HotseatState {
  let state = createHotseatMatch(config)
  for (const action of actions) state = applyHotseatAction(state, action)
  return state
}
