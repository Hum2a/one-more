import { describe, expect, it } from 'vitest'
import { RankedLedger, type RankedReadAccess, type RankedResult, type RankedState, type RankedStore } from './rankedLedger'

function fixture() {
  const state: RankedState = { seasons: [] }
  const verified = new Map<object, RankedResult>()
  let tail = Promise.resolve()
  const store: RankedStore = { transact(fn) { const next = tail.then(() => {const draft = structuredClone(state); const result = fn(draft); Object.assign(state,draft); return result}); tail = next.then(()=>{},()=>{}); return next } }
  const ledger = new RankedLedger(store,{async verifyFinishedMatch(proof) { return verified.get(proof as object) ?? null }})
  const access: RankedReadAccess = {accountId:'private-a', canShow:(id,scope)=>scope==='global' ? id!=='private-c' : id==='private-b', displayName:id=>(new Map([['private-a','Aster'],['private-b','Birch']]).get(id))}
  function proof(matchId:string, players:[string,string], outcome:RankedResult['outcome']='a') { const token={}; verified.set(token,{matchId,season:'one',players,outcome,finishedAtMs:100});return token }
  return {ledger, access, proof}
}
describe('authenticated ranked record and cosmetic projection',()=>{
  it('never counts raw browser claims, keeps private identities out of results and filters friends',async()=>{
    const {ledger,access,proof}=fixture();await ledger.rollover('one',0)
    await expect(ledger.award({matchId:'fake',players:['private-a','private-b'],outcome:'a'})).rejects.toThrow('Invalid ranked result')
    expect(await ledger.readView(access,'global')).toMatchObject({ownRecord:null,rewards:[],rows:[]})
    const token=proof('match-one',['private-a','private-b']);await Promise.all([ledger.award(token),ledger.award(token)])
    await ledger.award(proof('match-two',['private-c','private-b']))
    const view=await ledger.readView(access,'global')
    expect(view.ownRecord).toMatchObject({rating:1216,wins:1,played:1})
    expect(view.rewards).toEqual(['first-ranked-victory'])
    expect(view.rows.map(r=>r.displayName)).toEqual(['Aster','Birch'])
    expect(JSON.stringify(view)).not.toContain('private-')
    expect((await ledger.readView(access,'friends')).rows.map(r=>r.displayName)).toEqual(['Birch'])
    expect((await ledger.readView({...access,accountId:'private-b'},'friends')).rewards).toEqual([])
  })
  it('derives one season reward only once at rollover, including after replay retries',async()=>{
    const {ledger,access,proof}=fixture();await ledger.rollover('one',0)
    const tokens=Array.from({length:12},(_,i)=>proof(`match-${i}`,['private-a','private-b']))
    for(const token of tokens) await ledger.award(token)
    expect((await ledger.readView(access,'global')).ownRecord?.rating).toBeGreaterThanOrEqual(1300)
    expect((await ledger.readView(access,'global')).rewards).toEqual(['first-ranked-victory'])
    expect(await ledger.rollover('two',200)).toBe(true)
    expect(await ledger.rollover('two',200)).toBe(false)
    expect(await ledger.award(tokens[0])).toEqual({applied:false})
    const expected=['first-ranked-victory','season-gold']
    const view=await ledger.readView(access,'global')
    expect(view).toMatchObject({season:{id:'two',closed:false},ownRecord:null,rewards:expected})
    expect(await ledger.readView(access,'global','one')).toMatchObject({season:{id:'one',closed:true},rewards:expected})
    expect((await ledger.readView(access,'global')).rewards).toEqual(expected)
    await expect(ledger.readView(access,'global','missing')).rejects.toThrow('unavailable')
  })
})
