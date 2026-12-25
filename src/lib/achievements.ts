import type { BattleEvent, BattleState } from '../engine'

export const ACHIEVEMENTS = [
  { id: 'first-win', title: 'First victory', description: 'Win a battle.' },
  { id: 'five-one-mores', title: 'Extra turns', description: 'Earn five One Mores in one battle.' },
  { id: 'recruit-twenty', title: 'New allies', description: 'Recruit twenty shadows across battles.' },
  { id: 'untouched', title: 'Untouched', description: 'Win a battle without taking HP damage.' },
] as const

export type AchievementId = (typeof ACHIEVEMENTS)[number]['id']

export interface AchievementTracker {
  unlocked: AchievementId[]
  recruits: number
  battleId: string | null
  seenRecruits: number
  partyDamage: number
}

export function freshAchievementTracker(): AchievementTracker {
  return { unlocked: [], recruits: 0, battleId: null, seenRecruits: 0, partyDamage: 0 }
}

/** Call when the battle is created, before the first action. Existing stock is the baseline. */
export function startAchievementBattle(previous: AchievementTracker, battle: BattleState): AchievementTracker {
  return { ...previous, unlocked: [...previous.unlocked], battleId: battle.battleId, seenRecruits: battle.recruited.length, partyDamage: 0 }
}

/** Consume an engine event batch once; caller persists the returned plain JSON tracker. */
export function evaluateAchievements(previous: AchievementTracker, battle: BattleState, events: readonly BattleEvent[]): {
  tracker: AchievementTracker; newlyUnlocked: AchievementId[]
} {
  const tracker: AchievementTracker = previous.battleId === battle.battleId
    ? { ...previous, unlocked: [...previous.unlocked] }
    : startAchievementBattle(previous, battle)
  const newlyUnlocked: AchievementId[] = []
  const unlock = (id: AchievementId) => {
    if (tracker.unlocked.includes(id)) return
    tracker.unlocked.push(id)
    newlyUnlocked.push(id)
  }
  const currentRecruits = battle.recruited.length
  tracker.recruits += Math.max(0, currentRecruits - tracker.seenRecruits)
  tracker.seenRecruits = currentRecruits
  for (const event of events) {
    if (battle.party.some((member) => member.uid === event.targetUid)) {
      if (event.kind === 'damage' && event.amount) tracker.partyDamage += event.amount
      if (event.kind === 'instant') tracker.partyDamage += 1
    }
  }
  if (tracker.recruits >= 20) unlock('recruit-twenty')
  if (battle.stats.oneMores >= 5) unlock('five-one-mores')
  if (events.some((event) => event.kind === 'win')) {
    unlock('first-win')
    if (tracker.partyDamage === 0) unlock('untouched')
  }
  return { tracker, newlyUnlocked }
}
