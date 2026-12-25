import type { Stats } from './data'

export const MAX_PERSONA_SKILLS = 8
export const MAX_LEVEL = 99

export interface LearnRow { level: number; skillId: string }

export interface GrowthCurve {
  /** Flat bonus added to each stat on every level. */
  perLevel: Stats
  learnset: LearnRow[]
}

const st = (st: number, ma: number, en: number, ag: number, lu: number): Stats => ({ st, ma, en, ag, lu })

/** Per-Persona (and per-shadow-as-Persona) curves. Missing ids use DEFAULT_GROWTH. */
export const GROWTH: Record<string, GrowthCurve> = {
  arsene: { perLevel: st(2, 2, 1, 2, 1), learnset: [{ level: 2, skillId: 'eigaon' }, { level: 4, skillId: 'maeiga' }] },
  slime: { perLevel: st(2, 1, 2, 1, 1), learnset: [{ level: 2, skillId: 'rakukaja' }] },
  'jack-frost': { perLevel: st(1, 3, 1, 2, 1), learnset: [{ level: 2, skillId: 'bufula' }, { level: 3, skillId: 'mabufu' }] },
  mothman: { perLevel: st(1, 2, 1, 3, 1), learnset: [{ level: 2, skillId: 'zionga' }] },
  'black-frost': { perLevel: st(2, 2, 2, 1, 1), learnset: [{ level: 3, skillId: 'eiga' }] },
  loki: { perLevel: st(2, 3, 1, 2, 1), learnset: [{ level: 2, skillId: 'eigaon' }] },
  joker: { perLevel: st(2, 2, 1, 2, 2), learnset: [] },
  skull: { perLevel: st(3, 1, 2, 1, 1), learnset: [{ level: 3, skillId: 'assault-dive' }] },
  panther: { perLevel: st(1, 3, 1, 2, 1), learnset: [{ level: 3, skillId: 'agilao' }] },
  mona: { perLevel: st(1, 2, 1, 3, 2), learnset: [{ level: 3, skillId: 'media' }] },
  fox: { perLevel: st(3, 1, 1, 2, 1), learnset: [] },
  queen: { perLevel: st(2, 2, 2, 1, 1), learnset: [] },
  noir: { perLevel: st(2, 2, 1, 1, 2), learnset: [] },
  crow: { perLevel: st(2, 2, 1, 2, 1), learnset: [] },
}

export const DEFAULT_GROWTH: GrowthCurve = {
  perLevel: st(1, 1, 1, 1, 1),
  learnset: [],
}

export function growthFor(id: string): GrowthCurve {
  return GROWTH[id] ?? DEFAULT_GROWTH
}

export function xpToNext(level: number): number {
  return Math.round(36 * level * (1 + level * 0.08))
}

export function battleXpFor(tier: number, boss: boolean, difficulty: 'story' | 'easy' | 'normal' | 'hard' | 'merciless'): number {
  const base = boss ? 420 : 36 + tier * 26
  const scale = difficulty === 'story' ? 0.7 : difficulty === 'easy' ? 0.85 : difficulty === 'merciless' ? 1.5 : difficulty === 'hard' ? 1.3 : 1
  return Math.round(base * scale)
}
