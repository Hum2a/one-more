import type { BattleEvent } from '../engine'
import type { Sfx } from '../lib/audio'
import { primaryCueForEvents } from '../lib/sfxCues'
import type { Anim, Popup } from './types'

const MAIN_KINDS = ['damage', 'weak', 'crit', 'technical', 'resist', 'heal', 'buff', 'status', 'instant', 'barrier', 'counter', 'gun', 'switch', 'charge', 'all-out', 'baton', 'summon', 'showtime']

const CUE_TO_SFX: Record<string, Sfx> = {
  'sfx.win': 'win', 'sfx.lose': 'lose', 'sfx.all-out': 'all-out', 'sfx.instant': 'instant',
  'sfx.gun': 'gun', 'sfx.switch': 'switch', 'sfx.escape': 'escape', 'sfx.crit': 'crit',
  'sfx.weak': 'weak', 'sfx.technical': 'weak', 'sfx.heal': 'heal', 'sfx.negotiate': 'heal',
  'sfx.summon': 'summon', 'sfx.charge': 'buff', 'sfx.buff': 'buff', 'sfx.barrier': 'buff',
  'sfx.counter': 'buff', 'sfx.down': 'down', 'sfx.hit': 'hit', 'sfx.miss': 'miss',
}

export function sfxForEvents(events: BattleEvent[]): Sfx | null {
  const cue = primaryCueForEvents(events)
  if (cue && CUE_TO_SFX[cue]) return CUE_TO_SFX[cue]
  const kinds = new Set(events.map((e) => e.kind))
  if (kinds.has('telegraph') || kinds.has('level-up')) return 'buff'
  return null
}

export function popupsFromEvents(events: BattleEvent[], nextKey: () => number): Record<string, Popup> {
  const next: Record<string, Popup> = {}
  for (const e of events) {
    if (!e.targetUid) continue
    if (e.kind === 'damage' || e.kind === 'weak' || e.kind === 'crit' || e.kind === 'technical' || e.kind === 'resist' || e.kind === 'repel') {
      next[e.targetUid] = { amount: e.amount, label: `${e.kind === 'weak' ? 'WEAK ' : e.kind === 'crit' ? 'CRITICAL ' : e.kind === 'technical' ? 'TECHNICAL ' : ''}${e.amount ?? ''}`, key: nextKey() }
    } else if (e.kind === 'heal' || e.kind === 'drain') {
      next[e.targetUid] = { amount: e.amount, label: `+${e.amount ?? ''}`, key: nextKey() }
    } else if (e.kind === 'miss' || e.kind === 'null') {
      next[e.targetUid] = { label: e.kind === 'miss' ? 'MISS' : 'NULL', key: nextKey() }
    } else if (e.kind === 'instant') {
      next[e.targetUid] = { label: 'INSTANT KILL!', key: nextKey() }
    } else if (e.kind === 'status') {
      next[e.targetUid] = { label: e.text.includes('afflicted') ? e.text.split('afflicted with ')[1]?.replace('!', '').toUpperCase() ?? 'STATUS' : 'STATUS', key: nextKey() }
    }
  }
  return next
}

export function animFromEvents(events: BattleEvent[], nextKey: () => number): Anim | null {
  const priorities = ['all-out', 'showtime', 'crit', 'weak', 'technical', 'baton']
  const mainEvent = priorities.map((kind) => events.find((e) => e.actorUid && e.kind === kind)).find(Boolean)
    ?? events.find((e) => e.actorUid && MAIN_KINDS.includes(e.kind))
  if (!mainEvent) return null
  const targets = [...new Set(events.filter((e) => e.targetUid && e.targetUid !== mainEvent.actorUid).map((e) => e.targetUid!))]
  return {
    actorUid: mainEvent.actorUid,
    targetUids: targets,
    participantUids: mainEvent.participantUids ? [...new Set(mainEvent.participantUids)] : undefined,
    element: mainEvent.element,
    kind: mainEvent.skillId ? 'skill' : mainEvent.kind,
    impact: mainEvent.kind,
    key: nextKey(),
  }
}

export function bannerFromEvents(events: BattleEvent[]): string | null {
  const big = events.find((e) => ['one-more', 'baton', 'holdup', 'all-out', 'showtime', 'negotiate', 'charge', 'telegraph', 'summon', 'level-up', 'learn'].includes(e.kind))
  if (!big) return null
  if (big.kind === 'one-more') return 'ONE MORE!'
  if (big.kind === 'showtime') return big.text.toUpperCase()
  if (big.kind === 'baton') return 'BATON PASS!'
  if (big.kind === 'holdup') return 'HOLD UP!'
  if (big.kind === 'negotiate') return 'NEGOTIATION!'
  if (big.kind === 'charge') return 'CHARGED!'
  if (big.kind === 'telegraph') return 'TELEGRAPH!'
  if (big.kind === 'level-up') return 'LEVEL UP!'
  if (big.kind === 'learn') return 'NEW SKILL!'
  if (big.kind === 'summon') return 'REINFORCEMENTS!'
  return 'ALL-OUT ATTACK!'
}


/** Action-relative presentation offsets. Engine result has already been committed.
 * A short lead-in lets motion read before contact sound, popups and VFX.
 * Text-only outcomes remain immediate; reduced motion removes the lead-in.
 */
export function presentationLeadMs(events: BattleEvent[], reducedMotion: boolean): number {
  if (reducedMotion) return 0
  return events.some((event) => event.actorUid && MAIN_KINDS.includes(event.kind)) ? 90 : 0
}
