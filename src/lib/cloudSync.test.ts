import { describe, expect, it } from 'vitest'
import { freshDocument, exportSave, importSave } from './save'
import { applyCloudSave, mergeSyncSaves, projectSyncSave } from './cloudSync'

const fresh = () => projectSyncSave(freshDocument())
describe('offline cloud save projection and merge', () => {
  it('preserves valid progress and settings while stripping arbitrary asset data and local telemetry', () => {
    const local = freshDocument()
    local.settings.telemetryOptIn = true
    const malicious = { ...local, models: ['data:model/gltf-binary;AAAA'], progress: {
      ...local.progress, compendium: ['slime', 'https://example.invalid/asset.png'],
      personaXp: { arsene: { level: 2, xp: 3, skills: ['eiha', 'data:audio/wav;stuff'] }, 'asset.png': { level: 2 } },
      wallet: { ...local.progress.wallet, loadouts: { 'file://model.glb': { melee: 'rebel-knife' } } },
    } }
    const projected = projectSyncSave(malicious)
    expect(JSON.stringify(projected)).not.toMatch(/example.invalid|asset.png|data:|file:\/\/|telemetryOptIn/)
    expect(projected.progress.compendium).toContain('slime')
    const applied = applyCloudSave(local, projected)
    expect(applied.settings.telemetryOptIn).toBe(true)
    expect(importSave(exportSave(applied))).toEqual(applied)
  })
  it('combines independent preferences, slots, discoveries and progress collections', () => {
    const base = fresh(); const local = structuredClone(base); const cloud = structuredClone(base)
    local.settings.confirmActions = false; cloud.settings.musicOn = true
    local.progress.wallet.yen = 700; cloud.progress.wave = 3
    local.progress.compendium = ['slime']; cloud.progress.compendium = ['celestine']
    local.bestiary = { slime: { fire: 'weak' } }; cloud.bestiary = { slime: { phys: 'resist' } }
    local.slots[0] = { savedAt: 50, progress: local.progress }; cloud.slots[1] = { savedAt: 20, progress: cloud.progress }
    const merged = mergeSyncSaves(base, local, cloud)
    expect(merged.conflicts).toEqual([])
    expect(merged.document.settings).toMatchObject({ confirmActions: false, musicOn: true })
    expect(merged.document.progress).toMatchObject({ wave: 3, wallet: { yen: 700 }, compendium: ['celestine', 'slime'] })
    expect(merged.document.bestiary.slime).toEqual({ fire: 'weak', phys: 'resist' })
    expect(merged.document.slots.slice(0, 2)).not.toContain(null)
  })
  it('records collision and honors the choice without resurrecting forgotten species or deleted slots', () => {
    const base = fresh(); base.bestiary = { slime: { fire: 'weak' } }; base.slots[0] = { savedAt: 1, progress: base.progress }
    const local = structuredClone(base); const cloud = structuredClone(base)
    local.bestiary = {}; local.slots[0] = null; local.progress.wallet.yen = 100; cloud.progress.wallet.yen = 200
    const result = mergeSyncSaves(base, local, cloud)
    expect(result.conflicts).toContainEqual({ path: 'progress.wallet' })
    expect(result.document.bestiary).toEqual({}); expect(result.document.slots[0]).toBeNull()
    expect(mergeSyncSaves(base, local, cloud, 'keep-cloud').document.progress.wallet.yen).toBe(200)
    expect(mergeSyncSaves(base, local, cloud, 'keep-local').document.progress.wallet.yen).toBe(100)
  })
})
