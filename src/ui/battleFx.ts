import type { BattleEvent } from '../engine'
import type { Sfx } from '../lib/audio'
import type { Anim, Popup } from './types'

const MAIN_KINDS = ['damage', 'weak', 'crit', 'technical', 'resist', 'heal', 'buff', 'status', 'instant', 'barrier', 'counter', 'gun', 'switch', 'charge', 'all-out']

export function sfxForEvents(events: BattleEvent[]): Sfx | null {
  const kinds = new Set(events.map((e) => e.kind))
  if (kinds.has('win')) return 'win'
  if (kinds.has('lose')) return 'lose'
  if (kinds.has('all-out')) return 'all-out'
  if (kinds.has('instant')) return 'instant'
  if (kinds.has('gun')) return 'gun'
  if (kinds.has('switch')) return 'switch'
  if (kinds.has('escape')) return 'escape'
  if (kinds.has('crit')) return 'crit'
  if (kinds.has('weak') || kinds.has('technical')) return 'weak'
  if (kinds.has('heal')) return 'heal'
  if (kinds.has('negotiate')) return 'heal'
  if (kinds.has('summon')) return 'summon'
  if (kinds.has('charge') || kinds.has('telegraph') || kinds.has('level-up')) return 'buff'
  if (kinds.has('buff') || kinds.has('barrier') || kinds.has('counter')) return 'buff'
  if (kinds.has('down')) return 'down'
  if (kinds.has('damage')) return 'hit'
  if (kinds.has('miss')) return 'miss'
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
  const mainEvent = events.find((e) => e.actorUid && MAIN_KINDS.includes(e.kind))
  if (!mainEvent) return null
  const targets = [...new Set(events.filter((e) => e.targetUid && e.targetUid !== mainEvent.actorUid).map((e) => e.targetUid!))]
  return {
    actorUid: mainEvent.actorUid,
    targetUids: targets,
    element: mainEvent.element,
    kind: mainEvent.skillId ? 'skill' : mainEvent.kind,
    key: nextKey(),
  }
}

export function bannerFromEvents(events: BattleEvent[]): string | null {
  const big = events.find((e) => ['one-more', 'baton', 'holdup', 'all-out', 'negotiate', 'charge', 'telegraph', 'summon', 'level-up', 'learn'].includes(e.kind))
  if (!big) return null
  if (big.kind === 'one-more') return 'ONE MORE!'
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
