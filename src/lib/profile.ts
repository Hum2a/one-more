import type { BattleEvent, BattleState } from '../engine'
import { PERSONA_BY_ID } from '../game/data'
import { ACHIEVEMENTS, evaluateAchievements, freshAchievementTracker, startAchievementBattle, type AchievementId, type AchievementTracker } from './achievements'

export interface Profile {
  tracker: AchievementTracker
  playedSeconds: number
  wins: number
  losses: number
  escapes: number
  modeWins: Record<string, number>
  personaUses: Record<string, number>
  finishedBattle: boolean
  title?: AchievementId
  backdrop?: 'title'
  accent?: 'violet'
}

export function freshProfile(): Profile {
  return { tracker: freshAchievementTracker(), playedSeconds: 0, wins: 0, losses: 0, escapes: 0, modeWins: {}, personaUses: {}, finishedBattle: false }
}
const count = (v: unknown) => typeof v === 'number' && Number.isFinite(v) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(v))) : 0
export function normalizeProfile(value: unknown): Profile {
  if (!value || typeof value !== 'object') return freshProfile()
  const p = value as Partial<Profile>
  const t = p.tracker
  const unlocked = ACHIEVEMENTS.filter(a => Array.isArray(t?.unlocked) && t.unlocked.includes(a.id)).map(a=>a.id)
  return {
    tracker: { unlocked, recruits: count(t?.recruits), battleId: typeof t?.battleId === 'string' ? t.battleId : null, seenRecruits: count(t?.seenRecruits), partyDamage: count(t?.partyDamage) },
    playedSeconds: count(p.playedSeconds), wins: count(p.wins), losses: count(p.losses), escapes: count(p.escapes),
    modeWins: Object.fromEntries(['quick', 'waves', 'boss','palace','mementos','challenge'].map(mode => [mode, count(p.modeWins?.[mode])])),
    personaUses: Object.fromEntries(Object.keys(PERSONA_BY_ID).filter(id=>count(p.personaUses?.[id])>0).map(id=>[id,count(p.personaUses?.[id])])),
    finishedBattle: p.finishedBattle === true,
    ...(p.title && unlocked.includes(p.title) ? { title: p.title } : {}),
    ...(p.accent === 'violet' && unlocked.includes('five-one-mores') ? { accent: 'violet' as const } : {}),
    ...(p.backdrop === 'title' && unlocked.includes('untouched') ? { backdrop: 'title' as const } : {}),
  }
}
export function beginProfileBattle(previous: Profile, battle: BattleState): Profile {
  return { ...previous, tracker: startAchievementBattle(previous.tracker, battle), finishedBattle: false }
}
export function consumeProfile(previous: Profile, battle: BattleState, events: readonly BattleEvent[], mode: string) {
  const evaluated = evaluateAchievements(previous.tracker, battle, events)
  const profile = { ...previous, tracker: evaluated.tracker }
  if (!previous.finishedBattle && ['won', 'lost', 'escaped'].includes(battle.phase)) {
    profile.finishedBattle = true
    if (battle.phase === 'won') {
      profile.wins++
      profile.modeWins = { ...previous.modeWins, [mode]: (previous.modeWins[mode] ?? 0) + 1 }
    } else if (battle.phase === 'lost') profile.losses++
    else profile.escapes++
  }
  const counted = new Set<string>()
  for (const event of events) {
    if (!event.skillId || !event.actorUid) continue
    const member = battle.party.find(m => m.uid === event.actorUid)
    const id = member?.activePersonaId
    if (id && PERSONA_BY_ID[id] && !counted.has(id)) {
      counted.add(id)
      profile.personaUses = { ...profile.personaUses, [id]: (profile.personaUses[id] ?? 0) + 1 }
    }
  }
  return { profile, newlyUnlocked: evaluated.newlyUnlocked }
}
