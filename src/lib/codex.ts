/** Original in-game copy. Not sourced from wikis or official manuals. */

export interface CodexEntry {
  id: string
  title: string
  tags: string[]
  body: string
}

export const TUTORIAL_SEED = 2_026_122_4
export const TUTORIAL_PARTY = ['joker', 'skull', 'panther', 'mona'] as const
export const TUTORIAL_ENEMIES = ['slime', 'jack-frost', 'mothman'] as const

export const CODEX_ENTRIES: CodexEntry[] = [
  {
    id: 'weakness',
    title: 'Weakness',
    tags: ['affinity', 'knockdown', 'elements'],
    body: 'Every fighter has elements they hate. Hitting that hole knocks them down and opens a One More. Until you land a hit (or Analyze), their chart stays ???.',
  },
  {
    id: 'one-more',
    title: 'One More',
    tags: ['turn', 'knockdown'],
    body: 'A weakness hit or a critical grants One More: the same thief acts again immediately. Spend it yourself, or pass the baton.',
  },
  {
    id: 'baton-pass',
    title: 'Baton Pass',
    tags: ['one more', 'ally', 'power'],
    body: 'During One More, hand the extra action to an ally who has not acted this round. Rank climbs with each pass and the receiver hits harder with a splash of SP.',
  },
  {
    id: 'technical',
    title: 'Technical',
    tags: ['ailment', 'damage'],
    body: 'Burn, shock, freeze, dizzy and the rest set up Technical hits. Match the right element to an ailment for bonus damage and an easier knockdown.',
  },
  {
    id: 'ailments',
    title: 'Ailments',
    tags: ['status', 'burn', 'shock'],
    body: 'Status lasts a few turns. Shock and freeze make melee swings brutal. Sleep skips actions. Rage hits hard and defends poorly. Amrita Soda wipes the slate.',
  },
  {
    id: 'hold-up',
    title: 'Hold Up',
    tags: ['all-out', 'negotiate', 'down'],
    body: 'Knock every living shadow down at once for a Hold Up. Then pile on with an All-Out Attack, talk them down, or let them stand.',
  },
  {
    id: 'negotiate',
    title: 'Negotiation',
    tags: ['hold-up', 'yen', 'recruit'],
    body: 'In a Hold Up you can demand yen, an item, or a Persona card. Personality colours the odds. A refusal hands the shadows free turns, so read the room.',
  },
  {
    id: 'wild-card',
    title: 'Wild Card',
    tags: ['joker', 'persona', 'switch'],
    body: 'Joker can switch Persona once per turn from the Persona list. Each mask brings its own skills and affinities. Analyze still belongs to Futaba.',
  },
  {
    id: 'guns',
    title: 'Guns and Down Shot',
    tags: ['ammo', 'knockdown'],
    body: 'Guns spend ammo. Down Shot guarantees one knockdown per battle. It is loud, finite, and perfect when you need a Hold Up now.',
  },
  {
    id: 'guard',
    title: 'Guard',
    tags: ['defence', 'knockdown'],
    body: 'Guard halves incoming damage and blocks knockdown for that turn. Use it when a sweep is coming or when you need to live one more round.',
  },
  {
    id: 'shortcuts',
    title: 'Shortcuts',
    tags: ['keyboard', 'help'],
    body: 'Digits 1–8 pick commands. Arrows (and WASD) move the highlight. Enter confirms. Esc or Backspace backs out. F cycles speed, T toggles auto, I inspects, ? lists every key.',
  },
]

export interface TutorialStep {
  id: string
  title: string
  body: string
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'welcome',
    title: 'Welcome to the show',
    body: 'This is a seeded practice fight. Same shadows every time. Skip whenever you like — you can replay it from Settings.',
  },
  {
    id: 'commands',
    title: 'Your move',
    body: 'Attack, Persona, Item, Guard, and Escape live here. Persona opens skills. Esc or a right-click backs out of a list.',
  },
  {
    id: 'weakness',
    title: 'Find the hole',
    body: 'Open Persona and look for a WEAK mark, or inspect a shadow. Fire melts slime. Ice hurts nobody named Jack Frost.',
  },
  {
    id: 'one-more',
    title: 'One More',
    body: 'A weakness hit knocks them down and lets you act again. Spend it or pass the baton to an ally who has not moved.',
  },
  {
    id: 'hold-up',
    title: 'Hold Up',
    body: 'Down the whole row for a Hold Up. All-Out Attack piles on. Talking can earn yen, loot, or a new mask for Joker.',
  },
]

export const TIP_IDS = ['weakness', 'one-more', 'technical', 'hold-up', 'negotiate'] as const
export type TipId = (typeof TIP_IDS)[number]

export function searchCodex(query: string, entries: readonly CodexEntry[] = CODEX_ENTRIES): CodexEntry[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return [...entries]
  return entries.filter((entry) => {
    const hay = `${entry.title} ${entry.tags.join(' ')} ${entry.body}`.toLowerCase()
    return hay.includes(needle)
  })
}

export function tipForEvents(kinds: readonly string[]): TipId | null {
  if (kinds.includes('negotiate')) return 'negotiate'
  if (kinds.includes('holdup')) return 'hold-up'
  if (kinds.includes('technical')) return 'technical'
  if (kinds.includes('one-more')) return 'one-more'
  if (kinds.includes('weak')) return 'weakness'
  return null
}

export function tutorialStepIndex(kinds: readonly string[], phase: string, pendingOneMore: boolean): number {
  if (kinds.includes('holdup') || phase === 'holdup') return 4
  if (kinds.includes('one-more') || pendingOneMore) return 3
  if (kinds.includes('weak')) return 2
  if (phase === 'player') return 1
  return 0
}
