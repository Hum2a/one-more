import { describe, expect, it } from 'vitest'
import { defaultWallet } from '../engine'
import { encodeTeamCode, parseTeamCode } from './teamCode'
import { applyTeamEquipment, normalizeTeamPresets } from './teamPresets'

const team = ['joker', 'skull', 'panther', 'mona']

describe('team presets', () => {
  it('retains valid named presets only', () => {
    const code = parseTeamCode(encodeTeamCode(team))
    expect(normalizeTeamPresets([{ name: ' First ', code }, { name: 'First', code }, { name: 'bad', code: {} }])).toEqual([{ name: 'First', code }])
  })

  it('swaps owned equipment without changing the input wallet', () => {
    const wallet = defaultWallet()
    wallet.items['rebel-knife'] = 1
    const code = parseTeamCode(encodeTeamCode(team, { joker: { melee: 'rebel-knife' } }))
    const next = applyTeamEquipment(wallet, code)
    expect(next.loadouts.joker.melee).toBe('rebel-knife')
    expect(next.items['rebel-knife']).toBe(0)
    expect(wallet.items['rebel-knife']).toBe(1)
  })

  it('rejects unowned gear atomically', () => {
    const wallet = defaultWallet()
    const code = parseTeamCode(encodeTeamCode(team, { joker: { melee: 'rebel-knife' } }))
    expect(() => applyTeamEquipment(wallet, code)).toThrow(/not owned/)
    expect(wallet.loadouts).toEqual({})
  })
})
