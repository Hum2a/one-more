import { CONTENT_VERSION, ITEMS, PARTY_BY_ID, SHADOW_BY_ID } from '../game/data'
import { makeCombatant, personaFromShadow } from './combatants'
import { startRound } from './turn'
import { SCHEMA_VERSION, type BattleState, type CreateOptions } from './types'

export function deriveBattleId(opts: CreateOptions): string {
  if (opts.id) return opts.id
  const seed = (opts.seed ?? 123456789) >>> 0
  const difficulty = opts.difficulty ?? 'normal'
  return `${seed}-${difficulty}-${opts.partyIds.join('.')}-${opts.enemyIds.join('.')}`
}

export function createBattle(opts: CreateOptions): BattleState {
  const difficulty = opts.difficulty ?? 'normal'
  const party = opts.partyIds.map((id, i) => makeCombatant(PARTY_BY_ID[id], 'party', i, difficulty))
  const enemies = opts.enemyIds.map((id, i) => makeCombatant(SHADOW_BY_ID[id], 'enemy', i, difficulty))
  if (opts.carry) {
    for (const member of party) {
      const saved = opts.carry[member.defId]
      if (saved) { member.hp = Math.max(1, Math.min(member.maxHp, saved.hp)); member.sp = Math.max(0, Math.min(member.maxSp, saved.sp)) }
    }
  }
  const recruited = structuredClone(opts.recruited ?? [])
  for (const card of recruited) {
    const owner = party.find((member) => member.defId === card.ownerDefId) ?? party[0]
    const joker = party.find((member) => member.defId === 'joker')
    const shadow = SHADOW_BY_ID[card.shadowId]
    if (joker?.personaStock && shadow && !joker.personaStock.some((persona) => persona.id === shadow.id)) {
      joker.personaStock.push(personaFromShadow(shadow))
    } else if (owner && !owner.skills.includes(card.skillId)) {
      owner.skills.push(card.skillId)
      owner.bonusSkills.push(card.skillId)
    }
  }
  const state: BattleState = {
    schemaVersion: SCHEMA_VERSION,
    contentVersion: CONTENT_VERSION,
    party, enemies, round: 1, queue: [], queueIndex: 0, activeUid: '', phase: 'player',
    pendingOneMore: false, batonRank: 0, batonChain: [], actedUids: [],
    items: { ...Object.fromEntries(ITEMS.map((i) => [i.id, i.stock])), ...opts.items },
    difficulty, rngState: (opts.seed ?? 123456789) >>> 0, log: ['The shadows stir…'],
    stats: { damageDealt: 0, allOuts: 0, turnsTaken: 0, oneMores: 0, yenEarned: 0, negotiationsWon: 0 },
    bossWeakness: enemies.some((e) => e.defId === 'satan') ? 'fire' : undefined,
    battleId: deriveBattleId(opts),
    recruited, downShotUsed: false,
  }
  startRound(state, [])
  return state
}
