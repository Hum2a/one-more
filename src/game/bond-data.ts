/** Original progression rules and short dialogue-free rank-up cards. */
export const BOND_THRESHOLDS = [0, 20, 50, 95, 150, 220, 310, 420, 550, 700, 880] as const
export const BOND_XP = { encounter: 10, floor: 15, palace: 30 } as const
export const BOND_PERKS = [
  { rank: 2, id: 'baton', label: 'Baton Pass power +5%', value: 0.05 },
  { rank: 3, id: 'follow-up', label: 'Follow-up chance +10%', value: 0.1 },
  { rank: 5, id: 'guard', label: 'Guard damage −10%', value: 0.1 },
  { rank: 7, id: 'sp', label: 'Recover 2 SP at battle start', value: 2 },
  { rank: 10, id: 'wild-card', label: 'Wild Card stock +1', value: 1 },
] as const
export const BOND_TEXT = [
  'A familiar rhythm starts to form.', 'A small opening becomes a shared opportunity.', 'The next move needs fewer words.',
  'A mistake turns into a lesson.', 'Trust holds when the pressure rises.', 'The quiet moments count too.',
  'Experience makes the team stronger.', 'Old doubts make room for a new resolve.', 'The team stands ready together.', 'A promise kept through every trial.',
] as const
