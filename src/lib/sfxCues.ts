import type { BattleEvent } from '../engine'

/** Every engine event kind, in one place so the cue table cannot drift. */
export const BATTLE_EVENT_KINDS = [
  'damage', 'heal', 'miss', 'weak', 'crit', 'resist', 'null', 'drain', 'repel', 'down',
  'one-more', 'baton', 'holdup', 'all-out', 'showtime', 'buff', 'status', 'guard', 'item', 'info',
  'win', 'lose', 'technical', 'negotiate', 'charge', 'summon', 'switch', 'escape',
  'instant', 'barrier', 'counter', 'gun',
] as const satisfies readonly BattleEvent['kind'][]

export type BattleEventKind = (typeof BATTLE_EVENT_KINDS)[number] | 'learn' | 'telegraph' | 'level-up'

export type CueId = string

export interface EventCuePlan {
  /** `'silent'` is an explicit no-op, not a missing mapping. */
  cue: CueId | 'silent'
  /** Extra package slots layered under the primary (element impacts). */
  layers?: CueId[]
  duck?: boolean
  cooldownMs: number
}

const IMPACT: Pick<EventCuePlan, 'cooldownMs' | 'duck'> = { cooldownMs: 55, duck: true }
const LIGHT: Pick<EventCuePlan, 'cooldownMs'> = { cooldownMs: 80 }
const UI: Pick<EventCuePlan, 'cooldownMs'> = { cooldownMs: 40 }

/**
 * One defined cue (or an explicit silent entry) per engine event kind.
 * Playback is a no-op when that slot has no loaded package buffer.
 */
export const EVENT_CUES: Record<BattleEventKind, EventCuePlan> = {
  damage: { cue: 'sfx.hit', cooldownMs: 45, duck: true },
  heal: { cue: 'sfx.heal', ...LIGHT },
  miss: { cue: 'sfx.miss', ...LIGHT },
  weak: { cue: 'sfx.weak', ...IMPACT },
  crit: { cue: 'sfx.crit', ...IMPACT },
  resist: { cue: 'sfx.resist', ...LIGHT },
  null: { cue: 'silent', cooldownMs: 0 },
  drain: { cue: 'sfx.drain', ...LIGHT },
  repel: { cue: 'sfx.repel', ...LIGHT },
  down: { cue: 'sfx.down', ...IMPACT },
  'one-more': { cue: 'silent', cooldownMs: 0 },
  baton: { cue: 'sfx.baton', ...LIGHT },
  holdup: { cue: 'sfx.holdup', ...LIGHT },
  showtime: { cue: 'silent', cooldownMs: 0 },
  'all-out': { cue: 'sfx.all-out', cooldownMs: 120, duck: true },
  buff: { cue: 'sfx.buff', ...LIGHT },
  status: { cue: 'sfx.status', ...LIGHT },
  guard: { cue: 'sfx.guard', ...LIGHT },
  item: { cue: 'sfx.item', ...LIGHT },
  info: { cue: 'silent', cooldownMs: 0 },
  win: { cue: 'sfx.win', cooldownMs: 200 },
  lose: { cue: 'sfx.lose', cooldownMs: 200 },
  technical: { cue: 'sfx.technical', ...IMPACT },
  negotiate: { cue: 'sfx.negotiate', ...LIGHT },
  charge: { cue: 'sfx.charge', ...LIGHT },
  summon: { cue: 'sfx.summon', ...LIGHT },
  switch: { cue: 'sfx.switch', ...UI },
  escape: { cue: 'sfx.escape', ...LIGHT },
  instant: { cue: 'sfx.instant', ...IMPACT },
  barrier: { cue: 'sfx.barrier', ...LIGHT },
  counter: { cue: 'sfx.counter', ...IMPACT },
  gun: { cue: 'sfx.gun', ...IMPACT },
  learn: { cue: 'sfx.buff', ...LIGHT },
  telegraph: { cue: 'sfx.charge', ...LIGHT },
  'level-up': { cue: 'sfx.win', ...LIGHT },
}

const PRIORITY: BattleEventKind[] = [
  'win', 'lose', 'all-out', 'instant', 'gun', 'switch', 'escape', 'crit', 'weak',
  'technical', 'heal', 'negotiate', 'summon', 'charge', 'buff', 'barrier', 'counter',
  'down', 'damage', 'miss', 'status', 'guard', 'item', 'baton', 'holdup', 'drain',
  'repel', 'resist',
]

export function elementLayer(element: BattleEvent['element']): CueId | null {
  if (!element) return null
  return `sfx.elem.${element}`
}

export interface ScheduledCue {
  id: CueId
  gain: number
  playbackRate: number
  duck?: boolean
}

/**
 * Expand a batch of events into package cue ids. Multi-hit batches share a
 * cooldown and stepped gain so they do not clip or spike.
 */
export function cuesForEvents(events: BattleEvent[], rng: () => number = Math.random): ScheduledCue[] {
  const scheduled: ScheduledCue[] = []
  const counts = new Map<CueId, number>()
  for (const event of events) {
    const plan = EVENT_CUES[event.kind]
    if (!plan || plan.cue === 'silent') continue
    const n = (counts.get(plan.cue) ?? 0) + 1
    counts.set(plan.cue, n)
    const gain = Math.max(0.28, 1 / Math.sqrt(n))
    const playbackRate = 0.97 + rng() * 0.06
    scheduled.push({ id: plan.cue, gain, playbackRate, duck: plan.duck })
    const layer = elementLayer(event.element)
    if (layer && (event.kind === 'damage' || event.kind === 'weak' || event.kind === 'crit' || event.kind === 'technical' || event.kind === 'gun')) {
      scheduled.push({ id: layer, gain: gain * 0.55, playbackRate: 0.96 + rng() * 0.08 })
    }
  }
  return scheduled
}

/** Highest-priority cue id in a batch, or null when the batch is silent. */
export function primaryCueForEvents(events: BattleEvent[]): CueId | null {
  const kinds = new Set(events.map((event) => event.kind))
  for (const kind of PRIORITY) {
    if (!kinds.has(kind)) continue
    const plan = EVENT_CUES[kind]
    if (plan.cue === 'silent') continue
    return plan.cue
  }
  return null
}

export function cueCooldownMs(cueId: CueId): number {
  for (const plan of Object.values(EVENT_CUES)) {
    if (plan.cue === cueId) return plan.cooldownMs
  }
  return 50
}
