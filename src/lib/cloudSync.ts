import { PARTY_BY_ID, PERSONA_BY_ID, SHADOW_BY_ID, SKILLS } from '../game/data'
import { normalizeBestiary, type Bestiary } from './bestiary'
import { canonicalize, normalizeProgress, normalizeSettings, SAVE_SCHEMA_VERSION, seal, SLOT_COUNT, type SaveDocument, type SaveProgress, type SaveSettings, type SaveSlot } from './save'

/** Only the player's offline save data crosses the account boundary. */
export type SyncSettings = Omit<SaveSettings, 'telemetryOptIn'>
export interface SyncSave {
  settings: SyncSettings
  progress: SaveProgress
  slots: (SaveSlot | null)[]
  autosave: SaveSlot | null
  bestiary: Bestiary
}
const own = (value: object, key: string) => Object.hasOwn(value, key)
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const knownPersonas = new Set([...Object.keys(PERSONA_BY_ID), ...Object.keys(SHADOW_BY_ID)])

function allowRecord(value: unknown, allowed: (key: string) => boolean) {
  return Object.fromEntries(Object.entries(record(value)).filter(([key]) => allowed(key)))
}
function cleanProgress(value: unknown): SaveProgress {
  const raw = record(value)
  const wallet = record(raw.wallet)
  const personas = allowRecord(raw.personaXp, id => knownPersonas.has(id))
  for (const [id, entry] of Object.entries(personas)) {
    const data = record(entry)
    personas[id] = { ...data, skills: Array.isArray(data.skills) ? data.skills.filter(skill => typeof skill === 'string' && own(SKILLS, skill)) : [] }
  }
  const compendium = Array.isArray(raw.compendium) ? raw.compendium.filter((id): id is string => typeof id === 'string' && (knownPersonas.has(id) || own(SHADOW_BY_ID, id))) : []
  return normalizeProgress({ ...raw, wallet: { ...wallet, loadouts: allowRecord(wallet.loadouts, id => own(PARTY_BY_ID, id)) },
    personaXp: personas, thiefXp: allowRecord(raw.thiefXp, id => own(PARTY_BY_ID, id)), compendium: [...new Set(compendium)] })
}
function cleanSlot(value: unknown): SaveSlot | null {
  const raw = record(value)
  if (!Object.keys(raw).length) return null
  return { savedAt: typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? Math.max(0, Math.floor(raw.savedAt)) : 0, progress: cleanProgress(raw.progress) }
}

/** Strict projection, never store arbitrary object keys, URLs, binaries or diagnostics. */
export function projectSyncSave(value: unknown): SyncSave {
  const raw = record(value)
  const { telemetryOptIn: _localOnly, ...settings } = normalizeSettings(raw.settings)
  const slots = Array.isArray(raw.slots) ? raw.slots : []
  return { settings, progress: cleanProgress(raw.progress), slots: Array.from({ length: SLOT_COUNT }, (_, i) => cleanSlot(slots[i])),
    autosave: cleanSlot(raw.autosave), bestiary: normalizeBestiary(allowRecord(raw.bestiary, id => own(SHADOW_BY_ID, id))) }
}

/** Retain device-specific diagnostics permission when applying a cloud copy. */
export function applyCloudSave(local: SaveDocument, remote: SyncSave): SaveDocument {
  const clean = projectSyncSave(remote)
  return seal({ schemaVersion: SAVE_SCHEMA_VERSION, ...clean, settings: { ...clean.settings, telemetryOptIn: local.settings.telemetryOptIn } })
}

const equal = (a: unknown, b: unknown) => a === undefined || b === undefined ? a === b : canonicalize(a) === canonicalize(b)
export type SyncChoice = 'merge' | 'keep-local' | 'keep-cloud'
export interface SyncConflict { path: string }
export interface SyncMerge { document: SyncSave; conflicts: SyncConflict[] }

/** Three-way merge uses the last shared baseline. Local is the last *accepted* writer,
 * not a potentially untrusted device clock. Distinct edits survive independently.
 */
export function mergeSyncSaves(base: SyncSave, local: SyncSave, cloud: SyncSave, choice: SyncChoice = 'merge'): SyncMerge {
  base = projectSyncSave(base); local = projectSyncSave(local); cloud = projectSyncSave(cloud)
  const conflicts: SyncConflict[] = []
  const pick = <T>(path: string, before: T, left: T, right: T): T => {
    if (equal(left, right) || equal(right, before)) return left
    if (equal(left, before)) return right
    conflicts.push({ path })
    return choice === 'keep-cloud' ? right : left
  }
  const map = <T>(path: string, before: Record<string,T>, left: Record<string,T>, right: Record<string,T>): Record<string,T> => {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(left), ...Object.keys(right)])].sort()
    return Object.fromEntries(keys.flatMap(key => {
      const result = pick(`${path}.${key}`, before[key], left[key], right[key]); return result === undefined ? [] : [[key, result]]
    }))
  }
  const collection = (path: string, before: string[], left: string[], right: string[]) => Object.keys(map(path,
    Object.fromEntries(before.map(key => [key,true])), Object.fromEntries(left.map(key => [key,true])), Object.fromEntries(right.map(key => [key,true]))))
  const settings = map<unknown>('settings', { ...base.settings, tipsSeen: undefined }, { ...local.settings, tipsSeen: undefined }, { ...cloud.settings, tipsSeen: undefined }) as unknown as SyncSettings
  settings.tipsSeen = collection('settings.tipsSeen', base.settings.tipsSeen, local.settings.tipsSeen, cloud.settings.tipsSeen)
  // Keep wallet and equipment together: no accidental duplication of sold/equipped items.
  const withoutCollections = ({ compendium: _compendium, personaXp: _personaXp, thiefXp: _thiefXp, ...progress }: SaveProgress) => progress
  const progress = map<unknown>('progress', withoutCollections(base.progress), withoutCollections(local.progress), withoutCollections(cloud.progress)) as unknown as Omit<SaveProgress, 'compendium' | 'personaXp' | 'thiefXp'>
  const mergedProgress = { ...progress,
    compendium: collection('progress.compendium', base.progress.compendium, local.progress.compendium, cloud.progress.compendium),
    personaXp: map('progress.personaXp', base.progress.personaXp, local.progress.personaXp, cloud.progress.personaXp),
    thiefXp: map('progress.thiefXp', base.progress.thiefXp, local.progress.thiefXp, cloud.progress.thiefXp) }
  const species = [...new Set([...Object.keys(base.bestiary), ...Object.keys(local.bestiary), ...Object.keys(cloud.bestiary)])]
  const bestiary: Bestiary = Object.fromEntries(species.map(key => [key, map(`bestiary.${key}`, base.bestiary[key] ?? {}, local.bestiary[key] ?? {}, cloud.bestiary[key] ?? {})]))
  const document = projectSyncSave({ settings, progress: mergedProgress, bestiary,
    slots: local.slots.map((slot, i) => pick(`slots.${i}`, base.slots[i], slot, cloud.slots[i])),
    autosave: pick('autosave', base.autosave, local.autosave, cloud.autosave) })
  return { document, conflicts }
}
