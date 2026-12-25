import { describe, expect, it } from 'vitest'
import { encodeTeamCode, parseTeamCode } from './teamCode'

const team = ['joker', 'skull', 'panther', 'mona']

describe('portable team codes', () => {
  it('round trips ids and equipment slots', () => {
    const code = encodeTeamCode(team, { joker: { melee: 'rebel-knife' } })
    expect(parseTeamCode(code)).toEqual({ version: 1, team, loadouts: { joker: { melee: 'rebel-knife' } } })
    expect(code).not.toContain('http')
  })

  it.each([
    { version: 1, team: ['joker', 'joker', 'panther', 'mona'], loadouts: {} },
    { version: 1, team: ['joker', 'skull', 'panther', 'unknown'], loadouts: {} },
    { version: 1, team, loadouts: { joker: { melee: 'unknown' } } },
    { version: 1, team, loadouts: { joker: { gun: 'rebel-knife' } } },
    { version: 1, team, loadouts: { unknown: {} } },
    { version: 1, team, loadouts: {}, jokerPersonaId: 'unknown' },
  ])('rejects illegal ids and loadouts', (value) => {
    expect(() => parseTeamCode(JSON.stringify(value))).toThrow()
  })
})

import { createBattle, switchPersona } from '../engine'
import { JOKER_PERSONAS } from '../game/data'
describe('single-player loadouts', () => {
  it('round trips a smaller roster and a selected legal starting Persona stock', () => {
    const personaId = JOKER_PERSONAS.find(p=>p.id !== 'arsene')!.id
    const code = parseTeamCode(encodeTeamCode(['joker'], {}, personaId, [personaId]))
    expect(code.team).toEqual(['joker'])
    expect(code.jokerStockIds).toEqual([personaId])
    const battle = createBattle({ partyIds: code.team, enemyIds: ['slime'], jokerPersonaId: code.jokerPersonaId, jokerStockIds: code.jokerStockIds, recruited: [{shadowId:personaId,shadowName:personaId,skillId:JOKER_PERSONAS.find(p=>p.id===personaId)!.skills[0],ownerDefId:'joker'}] })
    expect(battle.party[0].activePersonaId).toBe(personaId)
    expect(battle.party[0].personaStock?.map(p=>p.id)).toEqual([personaId])
    expect(switchPersona(battle, [], battle.party[0], 'arsene')).toBe(false)
    expect(battle.switchedUid).toBeUndefined()
  })
  it('rejects a starting Persona excluded from its stock, duplicates and empty teams', () => {
    const other = JOKER_PERSONAS.find(p=>p.id !== 'arsene')!.id
    expect(() => encodeTeamCode(['joker'], {}, 'arsene', [other])).toThrow()
    expect(() => encodeTeamCode(['joker'], {}, other, [other, other])).toThrow()
    expect(() => encodeTeamCode([])).toThrow()
  })
})

it('selects only already available opening skills without changing persistent progress', () => {
  const persona = JOKER_PERSONAS.find(p=>p.skills.length>1)!
  const code = parseTeamCode(encodeTeamCode(['joker'], {}, persona.id, [persona.id], [persona.skills[0]]))
  const state = createBattle({ partyIds: code.team, enemyIds: ['slime'], jokerPersonaId: code.jokerPersonaId, jokerStockIds: code.jokerStockIds, jokerSkillIds: code.jokerSkillIds })
  expect(state.party[0].skills).toEqual([persona.skills[0]])
  expect(state.personaXp[persona.id].skills).toEqual(persona.skills)
  expect(() => encodeTeamCode(['joker'], {}, persona.id, [persona.id], ['unrecognized'])).toThrow()
})
