import { describe, expect, it } from 'vitest'
import { runBattle } from './core'
import { greedy } from './policy'
import { DEFAULT_TUNING } from './types'

describe('perk-enabled balance sim', () => {
  it('compares 60 matched seeds with zero and full ranks without crashes or timeouts', () => {
    const partyIds = ['joker', 'skull', 'panther', 'mona']
    const report = (rank: number) => Array.from({ length: 60 }, (_, i) => runBattle({ partyIds, enemyIds: ['slime', 'diego', 'jack-frost'], seed: i + 1, tuning: DEFAULT_TUNING, maxSteps: 400, bondRanks: Object.fromEntries(partyIds.map(id => [id, rank])) }, greedy))
    const baseline = report(0), perk = report(10)
    expect(perk).toEqual(report(10))
    for (const batch of [baseline, perk]) expect(batch.filter(result => !['won', 'lost', 'escaped'].includes(result.outcome))).toEqual([])
    const metrics = (batch: typeof baseline) => ({ wins: batch.filter(result => result.outcome === 'won').length, damageTaken: batch.reduce((total,result)=>total+result.damageTaken,0), turns: batch.reduce((total,result)=>total+result.partyTurns,0) })
    console.info('matched-seed bond balance:', JSON.stringify({ rank0: metrics(baseline), rank10: metrics(perk) }))
  })
})
