import { JOKER_PERSONAS, SKILLS, type PersonaDef, type UnitDef } from '../game/data'
import type { Combatant, Difficulty, Side } from './types'

const DIFF_SCALE: Record<Difficulty, number> = { easy: 0.85, normal: 1, hard: 1.18 }

export function makeCombatant(def: UnitDef, side: Side, index: number, difficulty: Difficulty): Combatant {
  const scale = side === 'enemy' ? DIFF_SCALE[difficulty] : 1
  const maxHp = Math.round(def.hp * scale)
  return {
    uid: `${side}-${def.id}-${index}`,
    defId: def.id, name: def.name, persona: def.persona, role: def.role, side,
    maxHp, hp: maxHp, maxSp: def.sp, sp: def.sp,
    stats: { ...def.stats, st: Math.round(def.stats.st * scale), ma: Math.round(def.stats.ma * scale) },
    affinities: { ...def.affinities }, skills: [...def.skills], accent: def.accent, glyph: def.glyph,
    down: false, guarding: false,
    buffs: { atk: { stage: 0, turns: 0 }, def: { stage: 0, turns: 0 }, agi: { stage: 0, turns: 0 } },
    boss: !!def.boss, personality: def.personality, tier: def.tier ?? 1,
    passives: [...(def.passives ?? [])], ammo: def.ammo ?? 0, maxAmmo: def.ammo ?? 0,
    gunPower: def.gunPower ?? 52, discovered: {}, bonusSkills: [],
    ...(def.id === 'joker' ? {
      personaStock: structuredClone(JOKER_PERSONAS), activePersonaId: 'arsene',
      personaAccent: JOKER_PERSONAS[0].accent, personaGlyph: JOKER_PERSONAS[0].glyph,
    } : {}),
  }
}

export function personaFromShadow(def: UnitDef): PersonaDef {
  return {
    id: def.id, name: def.name, role: def.role, stats: { ...def.stats },
    affinities: { ...def.affinities }, skills: def.skills.filter((id) => SKILLS[id]?.kind !== 'charge'),
    passives: [...(def.passives ?? [])], accent: def.accent, glyph: def.glyph,
  }
}
