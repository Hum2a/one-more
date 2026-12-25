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
