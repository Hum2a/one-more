import { describe, expect, it } from 'vitest'
import { applyAction, createBattle, hashState } from './index'
import { dealDamage } from './damage'
import { wildcardSlots } from './bonds'
import { SHADOWS } from '../game/data'

const setup = (bondRanks?: Record<string, number>) => createBattle({ partyIds: ['joker', 'skull', 'panther', 'mona'], enemyIds: ['slime'], seed: 42, carry: { joker: { hp: 90, sp: 10 } }, bondRanks })
const skill = { id:'bond-test',name:'Test hit',kind:'damage' as const, element:'almighty' as const,power:150,spCost:0,accuracy:100,target:'enemy' as const,blurb:'' }

describe('Battle bond effects', () => {
  it('preserves legacy rank-zero hash and restores opening SP only when unlocked', () => {
    expect(hashState(setup())).toBe(hashState(setup({ joker: 0 })))
    expect(setup({ joker: 6 }).party[0].sp).toBe(10)
    expect(setup({ joker: 7 }).party[0].sp).toBe(12)
  })
  it('boosts Baton damage and guarding protection without a new random draw', () => {
    const normal = setup(), boosted = setup({ joker: 2 })
    normal.batonRank = boosted.batonRank = 2
    const a = dealDamage(normal, [], normal.party[0], normal.enemies[0], skill)
    const b = dealDamage(boosted, [], boosted.party[0], boosted.enemies[0], skill)
    expect(b.amount).toBeGreaterThan(a.amount)
    const plainGuard = setup(), perkGuard = setup({ joker: 5 })
    plainGuard.party[0].guarding = perkGuard.party[0].guarding = true
    const c = dealDamage(plainGuard, [], plainGuard.enemies[0], plainGuard.party[0], skill)
    const d = dealDamage(perkGuard, [], perkGuard.enemies[0], perkGuard.party[0], skill)
    expect(d.amount).toBeLessThan(c.amount)
  })
  it('increases Joker stock capacity at rank ten', () => {
    expect(wildcardSlots(9)).toBe(8); expect(wildcardSlots(10)).toBe(9)
    const recruited = SHADOWS.filter(row=>!row.boss).slice(0,8).map(row=>({shadowId:row.id,shadowName:row.name,skillId:row.skills[0],ownerDefId:'joker'}))
    const params = { partyIds:['joker','skull','panther','mona'], enemyIds:['slime'], seed:1, recruited }
    expect(createBattle(params).party[0].personaStock).toHaveLength(8)
    expect(createBattle({...params,bondRanks:{joker:10}}).party[0].personaStock).toHaveLength(9)
  })
  it('uses seeded qualifying knockdowns to grant follow-up hits', () => {
    let followups=0
    for(let seed=1;seed<=150;seed++) {
      const b=createBattle({partyIds:['joker','skull','panther','mona'],enemyIds:['slime'],seed,bondRanks:{skull:3}})
      b.activeUid=b.party[0].uid;b.phase='player';b.enemies[0].hp=b.enemies[0].maxHp=9999
      const action={type:'down-shot' as const,targetUid:b.enemies[0].uid}
      const r=applyAction(b,action)
      expect(applyAction(b,action)).toEqual(r)
      if(r.events.some(event=>event.text.includes('bond follow-up')))followups++
    }
    expect(followups).toBeGreaterThan(2);expect(followups).toBeLessThan(40)
  })
})
