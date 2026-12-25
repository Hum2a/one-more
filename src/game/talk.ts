import type { Personality } from './data'

export type ShadowMood = 'calm' | 'afraid' | 'hopeful' | 'angry'

export interface TalkAnswer {
  id: string
  label: string
  /** Shift applied to the next demand chance. */
  chanceDelta: number
  mood: ShadowMood
  reply: string
}

export interface TalkPrompt {
  question: string
  answers: TalkAnswer[]
}

/** Four original answers per personality. No copied source text. */
export const TALK_PROMPTS: Record<Personality, TalkPrompt> = {
  timid: {
    question: 'It flinches. What do you say?',
    answers: [
      { id: 'gentle', label: 'Keep your voice low', chanceDelta: 0.12, mood: 'afraid', reply: 'It nods, still shaking.' },
      { id: 'bribe', label: 'Promise a quiet exit', chanceDelta: 0.08, mood: 'hopeful', reply: 'It looks toward the dark like it wants out.' },
      { id: 'bluff', label: 'Pretend you already won', chanceDelta: -0.05, mood: 'afraid', reply: 'It believes you — maybe too much.' },
      { id: 'snap', label: 'Bark an order', chanceDelta: -0.18, mood: 'angry', reply: 'Fear flips into a desperate glare.' },
    ],
  },
  gloomy: {
    question: 'It stares at the floor. What do you try?',
    answers: [
      { id: 'listen', label: 'Let it talk first', chanceDelta: 0.1, mood: 'calm', reply: 'It mutters something almost like thanks.' },
      { id: 'offer', label: 'Offer a trinket up front', chanceDelta: 0.14, mood: 'hopeful', reply: 'A spark of interest. Rare.' },
      { id: 'joke', label: 'Crack a dry joke', chanceDelta: 0.02, mood: 'calm', reply: 'It almost smiles. Almost.' },
      { id: 'press', label: 'Push for an answer now', chanceDelta: -0.12, mood: 'angry', reply: 'It shuts down and bristles.' },
    ],
  },
  upbeat: {
    question: 'It grins like this is a game. Your move?',
    answers: [
      { id: 'play', label: 'Play along', chanceDelta: 0.16, mood: 'hopeful', reply: 'It laughs. This might actually work.' },
      { id: 'flatter', label: 'Praise the show', chanceDelta: 0.1, mood: 'calm', reply: 'It bows, delighted.' },
      { id: 'wager', label: 'Make it a wager', chanceDelta: 0.06, mood: 'hopeful', reply: 'It leans in, competitive.' },
      { id: 'spoil', label: 'Cut the act short', chanceDelta: -0.15, mood: 'angry', reply: 'The grin drops. Bad call.' },
    ],
  },
  irritable: {
    question: 'It is already scowling. How do you open?',
    answers: [
      { id: 'space', label: 'Give it room', chanceDelta: 0.08, mood: 'calm', reply: 'The scowl eases a fraction.' },
      { id: 'honest', label: 'Admit you are tired too', chanceDelta: 0.05, mood: 'calm', reply: 'It snorts. That almost counts as respect.' },
      { id: 'challenge', label: 'Match the glare', chanceDelta: -0.08, mood: 'angry', reply: 'It likes a fight more than a deal.' },
      { id: 'mock', label: 'Mock the tantrum', chanceDelta: -0.22, mood: 'angry', reply: 'Now it wants blood.' },
    ],
  },
}

/** Four demand-reaction copy branches per personality (success money/item/recruit, refusal). */
export const REACTION_BRANCHES: Record<Personality, Record<'money' | 'item' | 'recruit' | 'refuse', string>> = {
  timid: {
    money: 'It dumps yen like the coins are on fire and bolts.',
    item: 'It shoves a pouch at you and vanishes into the dark.',
    recruit: 'It stammers a yes and folds into a Persona card.',
    refuse: 'It panics, scrambles up, and the pack follows.',
  },
  gloomy: {
    money: 'It counts the yen twice, sighs, and leaves it anyway.',
    item: 'It parts with a keepsake like it never wanted it.',
    recruit: 'It agrees, quiet, as if this was always going to happen.',
    refuse: 'It shakes its head and the others rise with it.',
  },
  upbeat: {
    money: 'It tosses the yen like confetti and skips off.',
    item: 'It makes a show of the gift, then waves goodbye.',
    recruit: 'It cheers and leaps into the stock like it was invited.',
    refuse: 'It laughs, hops up, and the pack takes a free swing.',
  },
  irritable: {
    money: 'It slams the yen down and storms out.',
    item: 'It hurls a prize at you and leaves before you thank it.',
    recruit: 'It growls a deal and becomes a card on principle.',
    refuse: 'It snaps, and the shadows take the insult personally.',
  },
}

export const MOOD_CHANCE: Record<ShadowMood, number> = {
  calm: 0,
  afraid: 0.08,
  hopeful: 0.1,
  angry: -0.16,
}
