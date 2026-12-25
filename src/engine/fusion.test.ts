import { createBattle } from "./create"
import { describe, expect, it } from 'vitest'
import { executeFusion, previewFusion, retirePersona, suggestFusion, validateFusionData, type FusionState } from './fusion'
import { SHADOW_BY_ID, SHADOWS } from '../game/data'

const makeState = (level = 99): FusionState => ({
  recruited: ['jack-frost', 'slime'].map((id) => ({ shadowId: id, shadowName: SHADOW_BY_ID[id].name, skillId: SHADOW_BY_ID[id].skills[0], ownerDefId: 'joker' })),
  compendium: ['jack-frost', 'slime'], personaXp: {}, jokerLevel: level,
})
const request = { first: 'jack-frost', second: 'slime', inherit: [] }

describe('Fusion', () => {
  it('validates the symmetric chart and all special ingredients/results', () => expect(validateFusionData()).toEqual([]))
  it('previews the exact special fusion, keeps the registry, consumes the inputs and preserves the original state', () => {
    const before = makeState()
    const preview = previewFusion(before, request)
    expect(preview).toMatchObject({ ok: true, resultId: 'black-frost', special: true })
    if (!preview.ok) throw new Error(preview.reason)
    const inherited = preview.inheritable.slice(0, preview.slots)
    const withSkills = { ...request, inherit: inherited }
    const fused = executeFusion(before, withSkills)
    expect(fused.preview).toEqual(previewFusion(before, withSkills))
    expect(fused.state.recruited.map((card) => card.shadowId)).toEqual(['black-frost'])
    expect(fused.state.personaXp['black-frost'].skills).toEqual([...preview.skills, ...inherited])
    expect(fused.state.compendium).toEqual(['jack-frost', 'slime', 'black-frost'])
    expect(before.recruited).toHaveLength(2)
    expect(executeFusion(fused.state, withSkills).state).toBe(fused.state)
  })
  it('provides deterministic, order-independent ordinary chart results', () => {
    const candidates = SHADOWS.filter((shadow) => !shadow.boss)
    let ordinary = 0
    for (let i = 0; i < candidates.length; i++) for (let j = i + 1; j < candidates.length; j++) {
      const a = candidates[i], b = candidates[j]
      const state = { ...makeState(), recruited: [a, b].map((unit) => ({ shadowId: unit.id, shadowName: unit.name, skillId: unit.skills[0], ownerDefId: 'joker' })) }
      const forward = previewFusion(state, { first: a.id, second: b.id, inherit: [] })
      const backward = previewFusion(state, { first: b.id, second: a.id, inherit: [] })
      expect(forward.ok).toBe(backward.ok)
      if (forward.ok && backward.ok && !forward.special) { expect(forward.resultId).toBe(backward.resultId); ordinary++ }
    }
    expect(ordinary).toBeGreaterThan(10)
  })
  it('refuses an occupied special result or duplicate inherited skill without mutating stock', () => {
    const state=makeState()
    const shadow=SHADOW_BY_ID['black-frost']
    const occupied={...state,recruited:[...state.recruited,{shadowId:shadow.id,shadowName:shadow.name,skillId:shadow.skills[0],ownerDefId:'joker'}]}
    expect(previewFusion(occupied,request)).toMatchObject({ok:false,reason:expect.stringContaining('No eligible')})
    const preview=previewFusion(state,request)
    if (!preview.ok) throw new Error(preview.reason)
    const id=preview.inheritable[0]
    expect(previewFusion(state,{...request,inherit:[id,id]})).toMatchObject({ok:false})
    const lent={...state,recruited:state.recruited.map(card=>({...card,ownerDefId:'skull'}))}
    expect(suggestFusion(lent)).toBeNull()
    expect(retirePersona(lent,'slime')).toBe(lent)
    expect(previewFusion(lent,request)).toMatchObject({ok:false})
  })
  it('uses learned parent skills and rejects passive, charge, redundant and excess inheritance', () => {
    const state=makeState()
    state.personaXp.slime={id:'slime',level:9,xp:10,skills:['charge','apt-pupil','agi','bufu','rakukaja','dia','garu','zio']}
    const preview=previewFusion(state,request)
    if (!preview.ok) throw new Error(preview.reason)
    expect(preview.inheritable).not.toContain('charge')
    expect(preview.inheritable).not.toContain('apt-pupil')
    expect(previewFusion(state,{...request,inherit:['charge']})).toMatchObject({ok:false})
    expect(previewFusion(state,{...request,inherit:preview.inheritable.slice(0,preview.slots+1)})).toMatchObject({ok:preview.inheritable.length<=preview.slots})
    const starter={...state,recruited:[...state.recruited,{shadowId:'arsene',shadowName:'Arsène',skillId:'eiha',ownerDefId:'joker'}]}
    expect(retirePersona(starter,'arsene')).toBe(starter)
    const noRecipe=previewFusion(state,{first:'satan',second:'slime',inherit:[]})
    expect(noRecipe).toMatchObject({ok:false})
  })
  it('rejects invalid skills, same input, level locks and permanent starter consumption', () => {
    for (const invalid of [{ ...request, inherit: ['unknown'] }, { ...request, second: 'jack-frost' }, { ...request, first: 'arsene' }]) {
      const state = makeState()
      expect(executeFusion(state, invalid).state).toBe(state)
    }
    expect(previewFusion(makeState(1), request)).toMatchObject({ ok: false })
    expect(retirePersona(makeState(), 'arsene').recruited).toHaveLength(2)
    expect(retirePersona(makeState(), 'slime').compendium).toContain('slime')
    expect(suggestFusion(makeState())).not.toBeNull()
  })
})

it('rejects unknown battle units and validates alternate roster card owners', () => {
  expect(() => createBattle({ partyIds: ['joker'], enemyIds: ['invalid-unit'] })).toThrow('unknown unit id')
  const unknownOwner = { shadowId: 'slime', shadowName: 'Slime', skillId: 'eiha', ownerDefId: 'not-in-party' }
  const state=createBattle({partyIds:['skull'], enemyIds:['joker'], recruited:[unknownOwner]})
  expect(state.enemies[0].defId).toBe('joker')
  expect(state.party[0].bonusSkills).toContain('eiha')
})
