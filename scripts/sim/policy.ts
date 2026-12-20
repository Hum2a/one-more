import { SKILLS, type Element, type Skill } from '../../src/game/data.ts'
import { activeCombatant, effectiveAffinity, living, skillCosts, type Action, type BattleState, type Combatant } from '../../src/engine/index.ts'
import type { PartyPolicy } from './types.ts'

function usable(actor: Combatant, skill: Skill | undefined): skill is Skill {
  if (!skill) return false
  const cost = skillCosts(actor, skill)
  return actor.sp >= cost.sp && actor.hp > cost.hp
}

function affinityVs(state: BattleState, foe: Combatant, element: Element) {
  return effectiveAffinity(state, foe, element)
}

/**
 * "Expert" baseline: reads true enemy affinities (as a player who has Analysed
 * everything would), heals the hurt, exploits weaknesses, passes the baton, and
 * All-Outs on Hold Up. It is a ceiling for skilled play, not average play.
 */
export const greedy: PartyPolicy = {
  name: 'greedy',
  choose(state): Action {
    if (state.phase === 'holdup') return { type: 'all-out' }
    const actor = activeCombatant(state)
    const foes = living(state.enemies)
    const allies = living(state.party)
    const standing = foes.filter((f) => !f.down)
    const targets = standing.length > 0 ? standing : foes
    const lowest = (list: Combatant[]) => [...list].sort((a, b) => a.hp - b.hp)[0]

    // 1. Revive a fallen ally.
    const fallen = state.party.find((c) => c.hp <= 0)
    if (fallen) {
      const recarm = actor.skills.map((id) => SKILLS[id]).find((s) => s?.kind === 'revive' && usable(actor, s))
      if (recarm) return { type: 'skill', skillId: recarm.id, targetUid: fallen.uid }
      if ((state.items['revival-bead'] ?? 0) > 0) return { type: 'item', itemId: 'revival-bead', targetUid: fallen.uid }
    }
    // 2. Heal the most hurt ally.
    const hurt = [...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
    if (hurt && hurt.hp / hurt.maxHp < 0.4) {
      const heal = actor.skills.map((id) => SKILLS[id]).filter((s) => s?.kind === 'heal' && s.target !== 'allAllies' && usable(actor, s)).sort((a, b) => b.power - a.power)[0]
      if (heal) return { type: 'skill', skillId: heal.id, targetUid: hurt.uid }
      if (hurt.hp / hurt.maxHp < 0.3 && (state.items.medicine ?? 0) > 0) return { type: 'item', itemId: 'medicine', targetUid: hurt.uid }
    }
    // 3. Exploit a weakness on a standing foe (single target first, then area).
    let best: { skill: Skill; target: Combatant; score: number } | undefined
    for (const id of actor.skills) {
      const skill = SKILLS[id]
      if (!usable(actor, skill) || skill.kind !== 'damage' || !skill.element) continue
      for (const foe of targets) {
        const aff = affinityVs(state, foe, skill.element)
        if (aff !== 'weak' || foe.down) continue
        const weakCount = skill.target === 'allEnemies' ? standing.filter((f) => affinityVs(state, f, skill.element!) === 'weak').length : 1
        const score = skill.power * weakCount - skillCosts(actor, skill).sp * 0.5
        if (!best || score > best.score) best = { skill, target: foe, score }
      }
    }
    if (best) return { type: 'skill', skillId: best.skill.id, targetUid: best.skill.target === 'allEnemies' ? undefined : best.target.uid }
    // 4. With a One More and nothing weak left to hit, hand the turn to a fresh ally.
    if (state.pendingOneMore) {
      const fresh = allies.find((c) => c.uid !== actor.uid && !state.actedUids.includes(c.uid))
      if (fresh) return { type: 'baton', targetUid: fresh.uid }
    }
    // 5. Strongest non-wasted damage skill if SP is comfortable.
    if (actor.sp > actor.maxSp * 0.35) {
      let pick: { skill: Skill; target: Combatant; score: number } | undefined
      for (const id of actor.skills) {
        const skill = SKILLS[id]
        if (!usable(actor, skill) || skill.kind !== 'damage' || !skill.element || skill.target === 'allAllies') continue
        for (const foe of targets) {
          const aff = affinityVs(state, foe, skill.element)
          if (aff === 'null' || aff === 'repel' || aff === 'drain' || aff === 'resist') continue
          const score = skill.power * (skill.target === 'allEnemies' ? targets.length : 1) * (skill.hits ? (skill.hits[0] + skill.hits[1]) / 2 : 1)
          if (!pick || score > pick.score) pick = { skill, target: foe, score }
        }
      }
      if (pick) return { type: 'skill', skillId: pick.skill.id, targetUid: pick.skill.target === 'allEnemies' ? undefined : pick.target.uid }
    }
    // 6. Gun with spare ammo, else a plain attack, else guard.
    const prey = lowest(targets)
    if (!prey) return { type: 'guard' }
    if (actor.ammo > actor.maxAmmo / 2 && affinityVs(state, prey, 'gun') !== 'null') return { type: 'gun', targetUid: prey.uid }
    if (affinityVs(state, prey, 'phys') === 'null' || affinityVs(state, prey, 'phys') === 'repel') return { type: 'guard' }
    return { type: 'attack', targetUid: prey.uid }
  },
}

/** Baseline "new player": random legal attack, skill or guard. Useful as a floor. */
export const random: PartyPolicy = {
  name: 'random',
  choose(state, rand): Action {
    if (state.phase === 'holdup') return rand() < 0.8 ? { type: 'all-out' } : { type: 'spare' }
    const actor = activeCombatant(state)
    const foes = living(state.enemies)
    const pickFoe = () => foes[Math.floor(rand() * foes.length)]
    const roll = rand()
    if (roll < 0.1) return { type: 'guard' }
    if (roll < 0.35) return { type: 'attack', targetUid: pickFoe().uid }
    const skills = actor.skills.map((id) => SKILLS[id]).filter((s) => usable(actor, s) && (s.kind === 'damage' || s.kind === 'heal' || s.kind === 'buff'))
    if (skills.length === 0) return { type: 'attack', targetUid: pickFoe().uid }
    const skill = skills[Math.floor(rand() * skills.length)]
    if (skill.target === 'enemy') return { type: 'skill', skillId: skill.id, targetUid: pickFoe().uid }
    if (skill.target === 'ally') {
      const allies = living(state.party)
      return { type: 'skill', skillId: skill.id, targetUid: allies[Math.floor(rand() * allies.length)].uid }
    }
    return { type: 'skill', skillId: skill.id, targetUid: actor.uid }
  },
}

export const POLICIES: Record<string, PartyPolicy> = { greedy, random }
