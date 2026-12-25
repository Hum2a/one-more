import { CONSUMABLES, CONTENT_VERSION, PARTY_BY_ID, UNIT_BY_ID } from '../game/data'
import { normalizeBondRanks, perkValues, wildcardSlots } from './bonds'
import { BOSS_SCRIPTS } from '../game/ai-data'
import { makeCombatant, personaFromShadow } from './combatants'
import { startRound } from './turn'
import { applySavedProgress, seedPersonaProgress, seedThiefProgress } from './xp'
import { SCHEMA_VERSION, type BattleState, type CreateOptions } from './types'

export function deriveBattleId(opts: CreateOptions): string {
  if (opts.id) return opts.id
  const seed = (opts.seed ?? 123456789) >>> 0
  const difficulty = opts.difficulty ?? 'normal'
  return `${seed}-${difficulty}-${opts.partyIds.join('.')}-${opts.enemyIds.join('.')}`
}

export function createBattle(opts: CreateOptions): BattleState {
  const difficulty = opts.difficulty ?? 'normal'
  const party = opts.partyIds.map((id, i) => makeCombatant(PARTY_BY_ID[id], 'party', i, difficulty, {
    loadout: opts.loadouts?.[id],
    thiefXp: opts.thiefXp?.[id],
  }))
  const enemies = opts.enemyIds.map((id, i) => {
    const def = UNIT_BY_ID[id] ?? PARTY_BY_ID[id]
    if (!def) throw new Error(`engine: unknown unit id ${id}`)
    return makeCombatant(def, 'enemy', i, difficulty)
  })
  const bondRanks = normalizeBondRanks(opts.bondRanks)
  const recruited = structuredClone(opts.recruited ?? [])
  for (const card of recruited) {
    const owner = party.find((member) => member.defId === card.ownerDefId) ?? party[0]
    const joker = party.find((member) => member.defId === 'joker')
    const shadow = UNIT_BY_ID[card.shadowId]
    if (card.ownerDefId === 'joker' && joker?.personaStock && shadow && !shadow.boss && joker.personaStock.length < wildcardSlots(bondRanks.joker ?? 0) && !joker.personaStock.some((persona) => persona.id === shadow.id)) {
      joker.personaStock.push(personaFromShadow(shadow))
    } else if (card.ownerDefId !== 'joker' && owner && !owner.skills.includes(card.skillId)) {
      owner.skills.push(card.skillId)
      owner.bonusSkills.push(card.skillId)
    }
  }
  const rotating = enemies.map((enemy) => BOSS_SCRIPTS[enemy.defId]).find((script) => script?.weaknessRotation?.length)
  const personaXp = { ...opts.personaXp }
  const thiefXp = { ...opts.thiefXp }
  for (const member of party) {
    thiefXp[member.defId] ??= seedThiefProgress(member.defId)
    if (member.personaStock) {
      for (const persona of member.personaStock) personaXp[persona.id] ??= seedPersonaProgress(persona.id, persona.skills)
    }
  }
  const state: BattleState = {
    schemaVersion: SCHEMA_VERSION,
    contentVersion: CONTENT_VERSION,
    party, enemies, round: 1, queue: [], queueIndex: 0, activeUid: '', phase: 'player',
    pendingOneMore: false, batonRank: 0, batonChain: [], actedUids: [],
    items: Object.fromEntries(CONSUMABLES.map((i) => [i.id, opts.items?.[i.id] ?? i.stock])),
    difficulty, rngState: (opts.seed ?? 123456789) >>> 0, log: ['The shadows stir…'],
    stats: { damageDealt: 0, allOuts: 0, turnsTaken: 0, oneMores: 0, yenEarned: 0, negotiationsWon: 0 },
    bossWeakness: rotating?.weaknessRotation?.[0],
    battleId: deriveBattleId(opts),
    recruited, downShotUsed: false,
    negotiationHistory: {},
    moods: {},
    talkBonus: {},
    compendium: [...(opts.compendium ?? [])],
    personaXp,
    thiefXp,
    ...(Object.keys(bondRanks).length ? { bondRanks } : {}),
  }
  applySavedProgress(state)
  if (opts.carry) {
    for (const member of state.party) {
      const saved = opts.carry[member.defId]
      if (saved) { member.hp = Math.max(opts.allowFallenCarry ? 0 : 1, Math.min(member.maxHp, saved.hp)); member.sp = Math.max(0, Math.min(member.maxSp, saved.sp)) }
    }
  }
  for (const member of state.party) if (member.hp > 0 && bondRanks[member.defId]) member.sp = Math.min(member.maxSp, member.sp + perkValues(bondRanks[member.defId] ?? 0).openingSp)
  startRound(state, [])
  return state
}
