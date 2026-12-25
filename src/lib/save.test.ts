import { SHADOW_BY_ID } from "../game/data"
import { startPalace } from "../modes/palaceSession"
import { describe, expect, it } from 'vitest'
import { defaultAudioSettings } from './audioSettings'
import { defaultPrefs, normalizePrefs } from './prefs'
import {
  LEGACY_MUTED_KEY, LEGACY_THEME_KEY, LEGACY_WALLET_KEY, SAVE_BACKUP_KEY, SAVE_KEY, SAVE_SCHEMA_VERSION,
  canonicalize, clearSlot, createLocalStorageAdapter, createMemoryAdapter, exportSave, fnv1a, fromLegacy, importSave, normalizeProgress,
  freshDocument, loadGame, openSaveAdapter, stampAutosave, withLiveState, writeSave, writeSlot,
} from './save'
import { parseTeamCode, encodeTeamCode } from './teamCode'

/**
 * Payload captured from the pre-schema wallet key (`localStorage['one-more:wallet']`).
 * Item counts that are absent stay at the stock defaults after normalisation.
 */
const CAPTURED_WALLET = '{"yen":8800,"items":{"medicine":7,"revival-bead":2,"life-ointment":1}}'

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial))
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
    values,
  }
}

describe('save format', () => {
  it('migrates a captured wallet and settings into schema 1', async () => {
    const legacy = memoryStorage({
      [LEGACY_WALLET_KEY]: CAPTURED_WALLET,
      [LEGACY_THEME_KEY]: 'persona-4',
      [LEGACY_MUTED_KEY]: '1',
    })
    const adapter = createMemoryAdapter()
    const loaded = await loadGame(adapter, legacy)
    expect(loaded.status).toBe('migrated-legacy')
    expect(loaded.document.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(loaded.document.progress.wallet.yen).toBe(8800)
    expect(loaded.document.progress.wallet.items.medicine).toBe(7)
    expect(loaded.document.progress.wallet.items['revival-bead']).toBe(2)
    expect(loaded.document.progress.wallet.items['life-ointment']).toBe(1)
    expect(loaded.document.progress.wallet.items['snuff-soul']).toBeGreaterThan(0)
    expect(loaded.document.settings).toEqual({
      theme: 'persona-4',
      muted: true,
      musicOn: false,
      audio: defaultAudioSettings(),
      telemetryOptIn: false,
      ...defaultPrefs(),
    })
    expect(loaded.document.bestiary).toEqual({})
    expect(legacy.values.has(LEGACY_WALLET_KEY)).toBe(false)
    const again = await loadGame(adapter, legacy)
    expect(again.status).toBe('ok')
    expect(again.document.progress.wallet.yen).toBe(8800)
  })

  it('round-trips an export exactly', () => {
    let doc = fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-3', muted: '0' })
    doc = writeSlot(doc, 1, 1_700_000_000_000)
    doc = stampAutosave(doc, 1_700_000_111_000)
    const text = exportSave(doc)
    expect(exportSave(importSave(text))).toBe(text)
    const parsed = JSON.parse(text) as { checksum: string; schemaVersion: number }
    expect(parsed.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(parsed.checksum).toMatch(/^[0-9a-f]{8}$/)
  })

  it('migrates a schema 5 save without losing progress', () => {
    const current = JSON.parse(exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: null, muted: null }))) as Record<string, unknown>
    const progress = { ...(current.progress as Record<string, unknown>) }
    delete progress.teamPresets
    const body: Record<string, unknown> = { ...current, schemaVersion: 5, progress }
    delete body.checksum
    const migrated = importSave(JSON.stringify({ ...body, checksum: fnv1a(canonicalize(body)) }))
    expect(migrated.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(migrated.progress.wallet.yen).toBe(8800)
    expect(migrated.progress.teamPresets).toEqual([])
  })

  it('exports and imports named team presets', () => {
    const doc = fromLegacy({ walletJson: null, theme: null, muted: null })
    const code = parseTeamCode(encodeTeamCode(['joker', 'skull', 'panther', 'mona']))
    const updated = withLiveState(doc, { ...doc.progress, teamPresets: [{ name: 'Main', code }] }, doc.settings)
    expect(importSave(exportSave(updated)).progress.teamPresets).toEqual([{ name: 'Main', code }])
  })

  it('rejects a tampered file and restores the backup without throwing', async () => {
    const adapter = createMemoryAdapter()
    let doc = fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-5', muted: '0' })
    await writeSave(adapter, doc)
    doc = writeSlot(doc, 0, 50)
    await writeSave(adapter, doc)
    const backup = await adapter.get(SAVE_BACKUP_KEY)
    expect(backup).toBeTruthy()
    const broken = (await adapter.get(SAVE_KEY))!.replace('8800', '1')
    await adapter.set(SAVE_KEY, broken)
    const loaded = await loadGame(adapter, null)
    expect(loaded.status).toBe('recovered-backup')
    expect(loaded.notice).toMatch(/backup/)
    expect(loaded.document.progress.wallet.yen).toBe(8800)
    expect(loaded.document.slots[0]).toBeNull()
    await adapter.set(SAVE_KEY, '{')
    await adapter.set(SAVE_BACKUP_KEY, '{')
    const reset = await loadGame(adapter, null)
    expect(reset.status).toBe('reset')
    expect(reset.document.progress.wallet.yen).not.toBeNaN()
  })

  it('deletes a slot and keeps the checksum valid', () => {
    let doc = fromLegacy({ walletJson: CAPTURED_WALLET, theme: null, muted: null })
    doc = writeSlot(doc, 2, 9)
    doc = clearSlot(doc, 2)
    expect(doc.slots[2]).toBeNull()
    expect(importSave(exportSave(doc)).slots.every((slot) => slot === null)).toBe(true)
  })

  it('falls back to localStorage when IndexedDB is missing', async () => {
    const storage = memoryStorage()
    const adapter = await openSaveAdapter(storage)
    await adapter.set(SAVE_KEY, exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: null, muted: null })))
    expect(storage.values.get(SAVE_KEY)).toContain(`"schemaVersion":${SAVE_SCHEMA_VERSION}`)
    const direct = createLocalStorageAdapter(storage)
    expect(await direct.get(LEGACY_WALLET_KEY)).toBeNull()
  })

  it('migrates a schema 1 document and keeps the captured wallet', () => {
    const current = JSON.parse(exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-3', muted: '0' }))) as Record<string, unknown>
    const settings = { theme: 'persona-3', muted: false, musicOn: false }
    const unsigned = {
      schemaVersion: 1,
      settings,
      progress: normalizeProgress(current.progress),
      slots: current.slots,
      autosave: current.autosave,
    }
    const checksum = fnv1a(canonicalize(unsigned))
    const legacy: Record<string, unknown> = { ...unsigned, checksum }
    const migrated = importSave(JSON.stringify(legacy))
    expect(migrated.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(migrated.settings.theme).toBe('persona-3')
    expect(migrated.settings.muted).toBe(false)
    expect(migrated.settings.audio).toEqual(defaultAudioSettings())
    expect(migrated.settings.telemetryOptIn).toBe(false)
    expect(migrated.settings.confirmActions).toBe(true)
    expect(migrated.bestiary).toEqual({})
    expect(migrated.progress.wallet.yen).toBe(8800)
    expect(migrated.progress.wallet.loadouts).toEqual({})
    expect(migrated.progress.compendium).toEqual([])
    expect(importSave(exportSave(migrated)).settings.audio.sfx.volume).toBe(1)
    legacy.checksum = '00000000'
    expect(() => importSave(JSON.stringify(legacy))).toThrow(/checksum/)
  })

  it('migrates a schema 2 document into prefs, bestiary, equipment and XP fields', () => {
    const body = {
      schemaVersion: 2,
      settings: { theme: 'persona-4', muted: true, musicOn: true, audio: defaultAudioSettings() },
      progress: JSON.parse(exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-4', muted: '1' }))).progress,
      slots: [null, null, null],
      autosave: null,
    }
    const checksum = fnv1a(canonicalize(body))
    const migrated = importSave(JSON.stringify({ ...body, checksum }))
    expect(migrated.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(migrated.settings.musicOn).toBe(true)
    expect(migrated.settings.recommendWeak).toBe(true)
    expect(migrated.settings.telemetryOptIn).toBe(false)
    expect(migrated.bestiary).toEqual({})
    expect(migrated.progress.thiefXp).toEqual({})
    expect(migrated.progress.personaXp).toEqual({})
  })

  it('falls back to default prefs when stored settings are invalid', () => {
    const sealed = fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-5', muted: '0' })
    const parsed = importSave(exportSave(sealed))
    expect(parsed.settings.textSize).toBe('normal')
    expect(parsed.settings.confirmActions).toBe(true)
    expect(normalizePrefs({ confirmActions: 'nope', textSize: 'gigantic' })).toEqual(defaultPrefs())
  })

  it('preserves a previously sealed save when optional settings are added', () => {
    const parsed = JSON.parse(exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: null, muted: null })))
    const { checksum: _checksum, ...body } = parsed
    for (const preference of ['keybindings', 'gamepadBindings', 'motion', 'highContrast', 'readingFont', 'colourPalette']) delete body.settings[preference]
    const saved = { ...body, checksum: fnv1a(canonicalize(body)) }
    const migrated = importSave(JSON.stringify(saved))
    expect(migrated.progress.wallet.yen).toBe(8800)
    expect(migrated.settings.keybindings).toEqual(defaultPrefs().keybindings)
    expect(importSave(exportSave(migrated))).toEqual(migrated)
    expect(() => importSave(JSON.stringify({ ...saved, progress: { ...saved.progress, wallet: { ...saved.progress.wallet, yen: 99 } } }))).toThrow(/checksum/)
  })

  it('checksums the canonical body', () => {
    expect(fnv1a('one-more')).toMatch(/^[0-9a-f]{8}$/)
    expect(() => importSave('{"schemaVersion":1,"checksum":"00000000"}')).toThrow(/checksum/)
  })

  it('migrates schema 5 stock and preserves recalled cards after export', () => {
    const current = freshDocument()
    const { recruited: _recruited, seenPersonas: _seenPersonas, ...oldProgress } = current.progress
    void _recruited
    void _seenPersonas
    const body = { schemaVersion: 5, settings: current.settings, progress: oldProgress, slots: current.slots, autosave: current.autosave, bestiary: current.bestiary }
    const migrated = importSave(JSON.stringify({ ...body, checksum: fnv1a(canonicalize(body)) }))
    expect(migrated.progress.recruited).toEqual([])
    const withStock = withLiveState(migrated, { ...migrated.progress, compendium: ['slime'], seenPersonas: ['slime', 'celestine'], recruited: [{ shadowId: 'slime', shadowName: 'Slime', skillId: 'lunge', ownerDefId: 'joker' }] }, migrated.settings)
    expect(importSave(exportSave(withStock)).progress.recruited[0].shadowId).toBe('slime')
    expect(importSave(exportSave(withStock)).progress.seenPersonas).toEqual(['slime', 'celestine'])
    const lent = withLiveState(migrated, { ...withStock.progress, recruited: [{ ...withStock.progress.recruited[0], ownerDefId: 'skull' }] }, migrated.settings)
    expect(importSave(exportSave(lent)).progress.recruited[0].ownerDefId).toBe('skull')
  })

  it('migrates a schema 2 document and defaults telemetry off', () => {
    const body = {
      schemaVersion: 2,
      settings: { theme: 'persona-5', muted: false, musicOn: false, audio: defaultAudioSettings() },
      progress: JSON.parse(exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-5', muted: '0' }))).progress,
      slots: [null, null, null],
      autosave: null,
    }
    const previous = { ...body, checksum: fnv1a(canonicalize(body)) }
    const migrated = importSave(JSON.stringify(previous))
    expect(migrated.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(migrated.settings.telemetryOptIn).toBe(false)
    expect(migrated.progress.wallet.yen).toBe(8800)
    expect(() => importSave(JSON.stringify({ ...previous, checksum: '00000000' }))).toThrow(/checksum/)
  })

  it('migrates a schema 3 document into prefs and an empty bestiary', () => {
    const body = {
      schemaVersion: 3,
      settings: { theme: 'persona-4', muted: true, musicOn: true, audio: defaultAudioSettings(), telemetryOptIn: true },
      progress: JSON.parse(exportSave(fromLegacy({ walletJson: CAPTURED_WALLET, theme: 'persona-4', muted: '1' }))).progress,
      slots: [null, null, null],
      autosave: null,
    }
    const migrated = importSave(JSON.stringify({ ...body, checksum: fnv1a(canonicalize(body)) }))
    expect(migrated.schemaVersion).toBe(SAVE_SCHEMA_VERSION)
    expect(migrated.settings.telemetryOptIn).toBe(true)
    expect(migrated.settings.confirmActions).toBe(true)
    expect(migrated.bestiary).toEqual({})
  })
})

it('roundtrips bond XP through live progress and a save slot', () => {
  const fresh=freshDocument()
  const withBonds=withLiveState(fresh,{...fresh.progress,bonds:{joker:220,mona:30}},fresh.settings)
  const document=importSave(exportSave(writeSlot(withBonds,0,123)))
  expect(document.progress.bonds).toEqual({joker:220,mona:30})
  expect(document.slots[0]?.progress.bonds).toEqual(document.progress.bonds)
  expect(importSave(exportSave(fresh)).progress.bonds).toBeUndefined()
})

it('preserves the rank-ten ninth Persona slot across export, import and slots', () => {
  const ids=['slime','jack-frost','mothman','diego','black-frost','lucy','cendrillon','quetzalcoatl']
  const base=freshDocument()
  const cards=ids.map(id=>({ shadowId:id, shadowName:SHADOW_BY_ID[id].name, skillId:SHADOW_BY_ID[id].skills[0], ownerDefId:'joker' }))
  const ranked=withLiveState(base,{...base.progress,bonds:{joker:880},recruited:cards,compendium:ids},base.settings)
  const roundtrip=importSave(exportSave(writeSlot(ranked,0,55)))
  expect(roundtrip.progress.recruited).toHaveLength(8)
  expect(roundtrip.slots[0]?.progress.recruited).toHaveLength(8)
  expect(normalizeProgress({...ranked.progress,bonds:{joker:700}}).recruited).toHaveLength(7)
})

it('migrates an actual schema-five bond/campaign save without changing old optional fields or slots', () => {
  const current=freshDocument()
  const {recruited:_cards,seenPersonas:_seen,...v5}=current.progress
  void _cards;void _seen
  const progress={...v5,bonds:{joker:220},palace:startPalace(42,v5.team,'normal')}
  const body={schemaVersion:5,settings:current.settings,progress,slots:[{savedAt:123,progress},null,null],autosave:null,bestiary:current.bestiary}
  const migrated=importSave(JSON.stringify({...body,checksum:fnv1a(canonicalize(body))}))
  expect(migrated.progress.bonds).toEqual(progress.bonds)
  expect(migrated.progress.palace?.run.seed).toBe(42)
  expect(migrated.slots[0]?.progress.bonds).toEqual(progress.bonds)
  expect(migrated.progress.recruited).toEqual([])
})

it('imports either independently produced schema-six team-preset or compendium saves',()=>{
  const doc=freshDocument()
  const teamCode=parseTeamCode(encodeTeamCode(['joker']))
  const {recruited:_r,seenPersonas:_s,...teamOnly}=doc.progress
  void _r;void _s
  const {teamPresets:_p,...compendiumOnly}=doc.progress
  void _p
  for(const progress of [{...teamOnly,teamPresets:[{name:'Solo',code:teamCode}]},{...compendiumOnly,recruited:[{shadowId:'slime',shadowName:'Slime',skillId:'lunge',ownerDefId:'joker'}]}]){
    const body={schemaVersion:6,progress,settings:doc.settings,slots:[{savedAt:12,progress},null,null],autosave:null,bestiary:doc.bestiary}
    const migrated=importSave(JSON.stringify({...body,checksum:fnv1a(canonicalize(body))}))
    expect(migrated.progress.teamPresets).toHaveLength('teamPresets'in progress?1:0)
    expect(migrated.slots[0]?.progress.recruited).toHaveLength('recruited'in progress?1:0)
  }
})
