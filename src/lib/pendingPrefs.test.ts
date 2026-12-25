import { describe, expect, it } from 'vitest'
import { defaultPrefs, normalizePrefs } from './prefs'
import { journalPrefs, recoverPrefs, settlePrefs, clearPendingPrefs, PENDING_PREFS_KEY } from './pendingPrefs'
function storageFixture() {
  const values = new Map<string,string>()
  return { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string,v: string) => {values.set(k,v)}, removeItem: (k:string) => {values.delete(k)} }
}
describe('pending preference write recovery',()=>{
  it('recovers last controller changes after immediate reload and keeps unrelated saved prefs',()=>{
    const storage=storageFixture(), saved=normalizePrefs({...defaultPrefs(),highContrast:true})
    const first=normalizePrefs({...saved,gamepadBindings:{...saved.gamepadBindings,confirm:6}})
    const second=normalizePrefs({...first,gamepadBindings:{...first.gamepadBindings,back:0}})
    const third=normalizePrefs({...second,gamepadBindings:{...second.gamepadBindings,confirm:1}})
    journalPrefs({gamepadBindings:first.gamepadBindings},first,storage)
    journalPrefs({gamepadBindings:second.gamepadBindings},second,storage)
    journalPrefs({gamepadBindings:third.gamepadBindings},third,storage)
    settlePrefs(first,storage)
    expect(recoverPrefs(saved,storage)).toEqual(third)
    settlePrefs(third,storage)
    expect(storage.getItem(PENDING_PREFS_KEY)).toBeNull()
    expect(recoverPrefs(third,storage)).toEqual(third)
  })
  it('ignores unrelated data, normalizes fields and clears on explicit save replacement',()=>{
    const storage=storageFixture(), saved=defaultPrefs()
    storage.setItem(PENDING_PREFS_KEY,JSON.stringify({quality:'invalid',wallet:{yen:99999},token:'not a preference',highContrast:true}))
    expect(recoverPrefs(saved,storage)).toEqual({...saved,highContrast:true})
    clearPendingPrefs(storage)
    expect(recoverPrefs(saved,storage)).toEqual(saved)
  })
})
