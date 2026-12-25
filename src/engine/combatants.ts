import { JOKER_PERSONAS, SKILLS, type PersonaDef, type UnitDef } from '../game/data'
import { applyLoadout } from './equipment'
import type { Combatant, Difficulty, EquipmentLoadout, PersonaProgress, Side, ThiefProgress } from './types'

const DIFF_SCALE: Record<Difficulty, number> = { story: 0.7, easy: 0.85, normal: 1, hard: 1.18, merciless: 1.35 }

export function makeCombatant(
  def: UnitDef,
  side: Side,
  index: number,
  difficulty: Difficulty,
  opts: { loadout?: EquipmentLoadout; thiefXp?: ThiefProgress; personaXp?: Record<string, PersonaProgress>; enemyScale?: number } = {},
): Combatant {
  const scale = side === 'enemy' ? (opts.enemyScale ?? DIFF_SCALE[difficulty]) : 1
  const thiefLevel = opts.thiefXp?.level ?? 1
  const maxHp = Math.round(def.hp * scale)
  const unit: Combatant = {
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
    level: thiefLevel, xp: opts.thiefXp?.xp ?? 0,
    ...(def.id === 'joker' ? {
      personaStock: structuredClone(JOKER_PERSONAS.filter((persona) => persona.id === 'arsene')), activePersonaId: 'arsene',
      personaAccent: JOKER_PERSONAS[0].accent, personaGlyph: JOKER_PERSONAS[0].glyph,
    } : {}),
  }
  if (side === 'party') applyLoadout(unit, opts.loadout)
  return unit
}

export function personaFromShadow(def: UnitDef): PersonaDef {
  return {
    id: def.id, name: def.name, role: def.role, stats: { ...def.stats },
    affinities: { ...def.affinities }, skills: def.skills.filter((id) => SKILLS[id]?.kind !== 'charge'),
    passives: [...(def.passives ?? [])], accent: def.accent, glyph: def.glyph,
  }
}
