import {normalizeChallengeSession} from '../modes/challengeSession'
import {normalizeChallengeBests,type ChallengeSession,type ChallengeBests} from '../modes/challenges'
import {normalizeMementosSession,normalizeMementosMeta,type MementosSession,type MementosMeta} from '../modes/mementosSession'
import { normalizeBonds, bondRank, wildcardSlots, type BondState } from '../engine/bonds'
import { normalizePalaceSession, type PalaceSession } from '../modes/palaceSession'
import { normalizeDifficultyRules } from '../engine/difficulty'
import { PERSONA_BY_ID, SKILLS } from '../game/data'
import { normalizeProfile, type Profile } from './profile'
import { normalizeWallet, type Wallet } from '../engine'
import type { PersonaProgress, ThiefProgress } from '../engine/types'
import { PARTY } from '../game/data'
import { defaultAudioSettings, normalizeAudioSettings, type AudioBusSettings } from './audioSettings'
import { emptyBestiary, normalizeBestiary, type Bestiary } from './bestiary'
import { normalizeCompendium } from './compendium'
import { SHADOW_BY_ID } from '../game/data'
import type { BattleState } from '../engine'
import { defaultPrefs, normalizePrefs, type GamePrefs } from './prefs'
import { normalizeTheme, type ThemeId } from './theme'
import { normalizeTeamPresets, type TeamPreset } from './teamPresets'

/** Current on-disk save schema. Bump only with a migration in `MIGRATIONS`. */
export const SAVE_SCHEMA_VERSION = 6
export type SaveSchemaVersion = typeof SAVE_SCHEMA_VERSION

export const SAVE_KEY = 'one-more:save'
export const SAVE_BACKUP_KEY = 'one-more:save-backup'
export const LEGACY_WALLET_KEY = 'one-more:wallet'
export const LEGACY_THEME_KEY = 'one-more:theme'
export const LEGACY_MUTED_KEY = 'one-more:muted'
export const SLOT_COUNT = 3

const PARTY_IDS = new Set(PARTY.map((unit) => unit.id))
const MODES = ['quick', 'waves', 'boss', 'palace', 'mementos', 'challenge'] as const
const DIFFICULTIES = ['story', 'easy', 'normal', 'hard', 'merciless'] as const
const BOSSES = ['satan', 'satanael'] as const

export type GameMode = (typeof MODES)[number]
export type GameDifficulty = (typeof DIFFICULTIES)[number]
export type BossId = (typeof BOSSES)[number]

export interface SaveSettings extends GamePrefs {
  theme: ThemeId
  muted: boolean
  musicOn: boolean
  /** Per-bus slider values. The Sound button still uses `muted`. */
  audio: AudioBusSettings
  /** Local diagnostics only. Off by default; never sent off-device. */
  telemetryOptIn: boolean
}

export interface SaveProgress {
  wallet: Wallet
  team: string[]
  mode: GameMode
  difficulty: GameDifficulty
  difficultyRules?: import('../engine/difficulty').DifficultyRules
  bossId: BossId
  wave: number
  personaXp: Record<string, PersonaProgress>
  thiefXp: Record<string, ThiefProgress>
  compendium: string[]
  palace?: PalaceSession
  mementos?: MementosSession
  mementosMeta?: MementosMeta
  challenge?: ChallengeSession
  challengeBests?: ChallengeBests
  teamPresets: TeamPreset[]
  jokerPersonaId?: string
  jokerStockIds?: string[]
  jokerSkillIds?: string[]
  profile?: Profile
  bonds?: BondState
  seenPersonas: string[]
  recruited: BattleState['recruited']
}

export interface SaveSlot {
  savedAt: number
  progress: SaveProgress
}

/** Document written to disk. `checksum` covers every other field. */
export interface SaveDocument {
  schemaVersion: SaveSchemaVersion
  checksum: string
  settings: SaveSettings
  progress: SaveProgress
  slots: (SaveSlot | null)[]
  autosave: SaveSlot | null
  /** Discovered affinities per shadow species. Shared across modes. */
  bestiary: Bestiary
}

export interface SaveAdapter {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

export type LoadStatus = 'ok' | 'recovered-backup' | 'migrated-legacy' | 'reset'

export interface LoadResult {
  document: SaveDocument
  status: LoadStatus
  /** Player-facing recovery copy. Empty when the save loaded cleanly. */
  notice: string
}

export class SaveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SaveError'
  }
}

type Loose = Record<string, unknown>

/**
 * Migrations from an older `schemaVersion` to the next one.
 * Each function receives a loose object at version N and returns version N+1
 * (without a checksum; `seal` recomputes it).
 */
const MIGRATIONS: Record<number, (raw: Loose) => Loose> = {
  // Schema 1 had theme, muted and musicOn. Schema 2 adds per-bus levels.
  // Legacy localStorage keys are imported by `fromLegacy`, not by this table.
  1: (raw) => {
    const previous = asLoose(raw.settings) ?? {}
    return {
      ...raw,
      schemaVersion: 2,
      settings: { ...previous, audio: previous.audio ?? defaultAudioSettings() },
    }
  },
  // Schema 3 adds the local telemetry opt-in, default off.
  2: (raw) => {
    const previous = asLoose(raw.settings) ?? {}
    return {
      ...raw,
      schemaVersion: 3,
      settings: { ...previous, telemetryOptIn: previous.telemetryOptIn === true },
    }
  },
  // Schema 4 adds gameplay/display prefs and the persistent bestiary.
  3: (raw) => {
    const previous = asLoose(raw.settings) ?? {}
    return {
      ...raw,
      schemaVersion: 4,
      settings: { ...previous, ...defaultPrefs() },
      bestiary: raw.bestiary ?? emptyBestiary(),
    }
  },
  // Schema 5 adds equipment loadouts on the wallet plus personaXp, thiefXp and compendium.
  4: (raw) => {
    const previous = asLoose(raw.progress) ?? {}
    return {
      ...raw,
      schemaVersion: 5,
      progress: {
        ...previous,
        personaXp: previous.personaXp ?? {},
        thiefXp: previous.thiefXp ?? {},
        compendium: previous.compendium ?? [],
      },
    }
  },
  // Schema 6 adds named, validated team presets to progress and save slots.
  5: (raw) => ({ ...raw, schemaVersion: 6 }),
}

export function defaultProgress(): SaveProgress {
  return {
    wallet: normalizeWallet(null),
    team: ['joker', 'skull', 'panther', 'mona'],
    mode: 'quick',
    difficulty: 'normal',
    bossId: 'satan',
    wave: 1,
    personaXp: {},
    thiefXp: {},
    compendium: [],
    teamPresets: [],
    seenPersonas: [],
    recruited: [],
  }
}

export function defaultSettings(): SaveSettings {
  return {
    theme: 'persona-5',
    muted: false,
    musicOn: false,
    audio: defaultAudioSettings(),
    telemetryOptIn: false,
    ...defaultPrefs(),
  }
}

function cloneProgress(progress: SaveProgress): SaveProgress {
  return {
    ...progress,
    team: [...progress.team],
    wallet: {
      yen: progress.wallet.yen,
      items: { ...progress.wallet.items },
      loadouts: Object.fromEntries(Object.entries(progress.wallet.loadouts ?? {}).map(([id, loadout]) => [id, { ...loadout }])),
    },
    personaXp: structuredClone(progress.personaXp ?? {}),
    thiefXp: structuredClone(progress.thiefXp ?? {}),
    compendium: [...progress.compendium],
    ...(progress.challenge ? {challenge:structuredClone(progress.challenge)}:{}),
    ...(progress.challengeBests ? {challengeBests:structuredClone(progress.challengeBests)}:{}),
    ...(progress.mementos ? {mementos:structuredClone(progress.mementos)}:{}),
    ...(progress.mementosMeta ? {mementosMeta:structuredClone(progress.mementosMeta)}:{}),
    ...(progress.palace ? { palace: structuredClone(progress.palace) } : {}),
    teamPresets: structuredClone(progress.teamPresets ?? []),
    ...(progress.profile ? { profile: structuredClone(progress.profile) } : {}),
    ...(progress.bonds ? { bonds: { ...progress.bonds } } : {}),
    seenPersonas: [...progress.seenPersonas],
    recruited: structuredClone(progress.recruited),
  }
}

export function normalizeProgress(value: unknown): SaveProgress {
  const fallback = defaultProgress()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<SaveProgress>
  const team = Array.isArray(raw.team)
    ? raw.team.filter((id): id is string => typeof id === 'string' && PARTY_IDS.has(id)).slice(0, 4)
    : fallback.team
  return {
    wallet: normalizeWallet(raw.wallet),
    team: team.length >= 1 ? [...new Set(team)] : fallback.team,
    ...(team.includes('joker') && typeof raw.jokerPersonaId === 'string' && Object.hasOwn(PERSONA_BY_ID, raw.jokerPersonaId) ? { jokerPersonaId: raw.jokerPersonaId } : {}),
    ...(team.includes('joker') && Array.isArray(raw.jokerStockIds) && raw.jokerStockIds.length > 0 && raw.jokerStockIds.every(id=>typeof id==='string' && Object.hasOwn(PERSONA_BY_ID,id)) ? { jokerStockIds: [...new Set(raw.jokerStockIds)] } : {}),
    ...(team.includes('joker') && raw.jokerPersonaId && Array.isArray(raw.jokerSkillIds) && raw.jokerSkillIds.length >= 1 && raw.jokerSkillIds.length <= 8 && raw.jokerSkillIds.every(id=>typeof id==='string' && Object.hasOwn(SKILLS,id)) ? { jokerSkillIds: [...new Set(raw.jokerSkillIds)] } : {}),
    mode: MODES.includes(raw.mode as GameMode) ? raw.mode as GameMode : fallback.mode,
    ...(raw.difficultyRules ? { difficultyRules: normalizeDifficultyRules(raw.difficultyRules) } : {}),
    difficulty: DIFFICULTIES.includes(raw.difficulty as GameDifficulty) ? raw.difficulty as GameDifficulty : fallback.difficulty,
    bossId: BOSSES.includes(raw.bossId as BossId) ? raw.bossId as BossId : fallback.bossId,
    wave: typeof raw.wave === 'number' && Number.isFinite(raw.wave) ? Math.max(1, Math.floor(raw.wave)) : 1,
    personaXp: normalizePersonaXp(raw.personaXp),
    thiefXp: normalizeThiefXp(raw.thiefXp),
    ...(raw.challenge ? {challenge:normalizeChallengeSession(raw.challenge)}:{}),
    ...(raw.challengeBests ? {challengeBests:normalizeChallengeBests(raw.challengeBests)}:{}),
    ...(raw.mementos ? {mementos:normalizeMementosSession(raw.mementos)}:{}),
    ...(raw.mementosMeta ? {mementosMeta:normalizeMementosMeta(raw.mementosMeta)}:{}),
    ...(raw.palace ? { palace: normalizePalaceSession(raw.palace) } : {}),
    ...(raw.profile ? { profile: normalizeProfile(raw.profile) } : {}),
    teamPresets: normalizeTeamPresets(raw.teamPresets),
    ...(raw.bonds ? { bonds: normalizeBonds(raw.bonds) } : {}),
    compendium: normalizeCompendium(raw.compendium),
    seenPersonas: normalizeCompendium(raw.seenPersonas),
    recruited: normalizeRecruited(raw.recruited, bondRank(normalizeBonds(raw.bonds).joker ?? 0)),
  }
}

function normalizeRecruited(value: unknown, rank = 0): BattleState['recruited'] {
  if (!Array.isArray(value)) return []
  const seen = new Set<string>()
  let jokerCards = 0
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return []
    const card = entry as Partial<BattleState['recruited'][number]>
    const shadow = typeof card.shadowId === 'string' ? SHADOW_BY_ID[card.shadowId] : null
    if (!shadow || shadow.boss || seen.has(shadow.id) || !card.ownerDefId || !PARTY_IDS.has(card.ownerDefId) || typeof card.skillId !== 'string' || !shadow.skills.includes(card.skillId)) return []
    if (card.ownerDefId === 'joker' && jokerCards >= wildcardSlots(rank) - 1) return []
    if (card.ownerDefId === 'joker') jokerCards++
    seen.add(shadow.id)
    return [{ shadowId: shadow.id, shadowName: shadow.name, skillId: card.skillId, ownerDefId: card.ownerDefId }]
  })
}

function normalizePersonaXp(value: unknown): Record<string, PersonaProgress> {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, PersonaProgress> = {}
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue
    const raw = entry as Partial<PersonaProgress>
    const level = typeof raw.level === 'number' ? Math.max(1, Math.floor(raw.level)) : 1
    const xp = typeof raw.xp === 'number' ? Math.max(0, Math.floor(raw.xp)) : 0
    const skills = Array.isArray(raw.skills) ? raw.skills.filter((skill): skill is string => typeof skill === 'string') : []
    out[id] = { id, level, xp, skills }
  }
  return out
}

function normalizeThiefXp(value: unknown): Record<string, ThiefProgress> {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, ThiefProgress> = {}
  for (const [id, entry] of Object.entries(value as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue
    const raw = entry as Partial<ThiefProgress>
    const level = typeof raw.level === 'number' ? Math.max(1, Math.floor(raw.level)) : 1
    const xp = typeof raw.xp === 'number' ? Math.max(0, Math.floor(raw.xp)) : 0
    out[id] = { id, level, xp }
  }
  return out
}

export function normalizeSettings(value: unknown): SaveSettings {
  const fallback = defaultSettings()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<SaveSettings>
  return {
    theme: normalizeTheme(raw.theme),
    muted: raw.muted === true,
    musicOn: raw.musicOn === true,
    audio: normalizeAudioSettings(raw.audio ?? fallback.audio),
    telemetryOptIn: raw.telemetryOptIn === true,
    ...normalizePrefs(raw),
  }
}

/** Schema 1 settings, without bus levels, for the pre-migration checksum. */
function legacySettingsV1(value: unknown): { theme: ThemeId; muted: boolean; musicOn: boolean } {
  const settings = normalizeSettings(value)
  return { theme: settings.theme, muted: settings.muted, musicOn: settings.musicOn }
}

/** Schema 2 settings, without telemetry, for the pre-migration checksum. */
function legacySettingsV2(value: unknown): { theme: ThemeId; muted: boolean; musicOn: boolean; audio: AudioBusSettings } {
  const settings = normalizeSettings(value)
  return { theme: settings.theme, muted: settings.muted, musicOn: settings.musicOn, audio: settings.audio }
}

/** Schema 3 settings, without prefs/bestiary, for the pre-migration checksum. */
function legacySettingsV3(value: unknown): { theme: ThemeId; muted: boolean; musicOn: boolean; audio: AudioBusSettings; telemetryOptIn: boolean } {
  const settings = normalizeSettings(value)
  return {
    theme: settings.theme,
    muted: settings.muted,
    musicOn: settings.musicOn,
    audio: settings.audio,
    telemetryOptIn: settings.telemetryOptIn,
  }
}

function normalizeSlot(value: unknown): SaveSlot | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Partial<SaveSlot>
  const savedAt = typeof raw.savedAt === 'number' && Number.isFinite(raw.savedAt) ? Math.floor(raw.savedAt) : 0
  return { savedAt, progress: normalizeProgress(raw.progress) }
}

/** FNV-1a 32-bit, lowercase hex. Stable for the same JavaScript string. */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

/** Sorted-key JSON so checksums and exports do not depend on key insertion order. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map((entry) => canonicalize(entry)).join(',')}]`
  const obj = value as Record<string, unknown>
  const keys = Object.keys(obj).sort()
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalize(obj[key])}`).join(',')}}`
}

function unsigned(body: Omit<SaveDocument, 'checksum'>): string {
  return canonicalize(body)
}

export function seal(body: Omit<SaveDocument, 'checksum'>): SaveDocument {
  return { ...body, checksum: fnv1a(unsigned(body)) }
}

export function freshDocument(): SaveDocument {
  return seal({
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: defaultSettings(),
    progress: defaultProgress(),
    slots: Array.from({ length: SLOT_COUNT }, () => null),
    autosave: null,
    bestiary: emptyBestiary(),
  })
}

function asLoose(value: unknown): Loose | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Loose
}

/**
 * Verify the checksum of the declared version, then run `MIGRATIONS`.
 * A migration changes the body, so the stored checksum is checked before the
 * step and the returned document is sealed again. A newer version is rejected.
 */
export function parseDocument(value: unknown): SaveDocument {
  let current = asLoose(value)
  if (!current) throw new SaveError('Save is not an object.')
  const declared = current.schemaVersion
  if (typeof declared !== 'number' || !Number.isInteger(declared) || declared < 1) throw new SaveError('Save has no schemaVersion.')
  let version = declared
  if (version > SAVE_SCHEMA_VERSION) throw new SaveError(`Save schema ${String(version)} is newer than this app.`)
  verifyChecksum(current, version)
  while (version < SAVE_SCHEMA_VERSION) {
    const step = MIGRATIONS[version]
    if (!step) throw new SaveError(`No migration from save schema ${version}.`)
    const next = asLoose(step(current))
    if (!next) throw new SaveError(`Migration from save schema ${version} failed.`)
    const nextVersion = next.schemaVersion
    if (typeof nextVersion !== 'number' || nextVersion !== version + 1) throw new SaveError('Migration did not advance schemaVersion.')
    current = next
    version = nextVersion
  }
  if (version !== SAVE_SCHEMA_VERSION) throw new SaveError(`Save schema ${String(version)} is newer than this app.`)
  return seal(documentBody(current))
}

function verifyChecksum(raw: Loose, version: number) {
  const checksum = raw.checksum
  if (typeof checksum !== 'string' || !/^[0-9a-f]{8}$/.test(checksum)) throw new SaveError('Save checksum is missing.')
  // Older releases sealed the exact persisted body before new optional settings
  // existed. Verify that representation before filling new defaults; otherwise
  // adding keybindings (or any optional preference) invalidates existing saves.
  const { checksum: _checksum, ...storedBody } = raw
  if (fnv1a(canonicalize(storedBody)) === checksum) return
  const body = version === SAVE_SCHEMA_VERSION ? documentBody(raw) : legacyChecksumBody(raw, version)
  if (fnv1a(canonicalize(body)) === checksum) return
  // Older exports did not have the teamPresets field in any progress snapshot.
  if (version < SAVE_SCHEMA_VERSION && fnv1a(canonicalize(stripTeamPresets(body))) === checksum) return
  const compatible=structuredClone(body) as Loose
  const trimAbsent=(normalized:unknown,source:unknown)=>{
    const target=asLoose(normalized), original=asLoose(source)
    if(!target||!original)return
    for(const key of ['teamPresets','recruited','seenPersonas'])if(!Object.hasOwn(original,key))delete target[key]
  }
  trimAbsent(compatible.progress,raw.progress)
  const originalSlots=Array.isArray(raw.slots)?raw.slots:[]
  if(Array.isArray(compatible.slots))compatible.slots.forEach((slot,i)=>trimAbsent(asLoose(slot)?.progress,asLoose(originalSlots[i])?.progress))
  trimAbsent(asLoose(compatible.autosave)?.progress,asLoose(raw.autosave)?.progress)
  if(fnv1a(canonicalize(compatible))===checksum)return
  // Schema 5 and the two additive schema-6 predecessors used different default
  // progress fields. A checksum over the exact saved body still authenticates
  // its corruption-detection checksum; the migration normalizes it afterward.
  if(version>=5){
    const original={schemaVersion:raw.schemaVersion,settings:raw.settings,progress:raw.progress,slots:raw.slots,autosave:raw.autosave,bestiary:raw.bestiary}
    if(fnv1a(canonicalize(original))===checksum)return
  }
  throw new SaveError('Save checksum does not match.')
}

function stripTeamPresets<T>(body: T): T {
  const copy = structuredClone(body) as Loose
  const strip = (slot: unknown) => {
    const progress = asLoose(asLoose(slot)?.progress)
    if (progress) delete progress.teamPresets
  }
  strip({ progress: copy.progress })
  if (Array.isArray(copy.slots)) copy.slots.forEach(strip)
  strip(copy.autosave)
  return copy as T
}

/** Body hashed by an older schema before `MIGRATIONS` runs. */
function legacyChecksumBody(raw: Loose, version: number) {
  const slotsRaw = Array.isArray(raw.slots) ? raw.slots : []
  const slots = Array.from({ length: SLOT_COUNT }, (_, index) => normalizeSlot(slotsRaw[index]))
  const progress = normalizeProgress(raw.progress)
  const autosave = normalizeSlot(raw.autosave)
  if (version === 1) {
    return { schemaVersion: 1, settings: legacySettingsV1(raw.settings), progress, slots, autosave }
  }
  if (version === 2) {
    return { schemaVersion: 2, settings: legacySettingsV2(raw.settings), progress, slots, autosave }
  }
  if (version === 3) {
    return { schemaVersion: 3, settings: legacySettingsV3(raw.settings), progress, slots, autosave }
  }
  if (version === 4) {
    const p4 = {
      bossId: progress.bossId,
      difficulty: progress.difficulty,
      mode: progress.mode,
      team: progress.team,
      wallet: { items: progress.wallet.items, yen: progress.wallet.yen },
      wave: progress.wave,
    }
    return { schemaVersion: 4, settings: normalizeSettings(raw.settings), progress: p4, slots, autosave, bestiary: normalizeBestiary(raw.bestiary) }
  }
  if (version === 5) {
    const withoutRecruited = (value: SaveProgress) => {
      const { recruited: _recruited, seenPersonas: _seenPersonas, ...rest } = value
      void _recruited
      void _seenPersonas
      return rest
    }
    return stripTeamPresets({
      schemaVersion: 5, settings: normalizeSettings(raw.settings),
      progress: withoutRecruited(progress),
      slots: slots.map((slot) => slot && { ...slot, progress: withoutRecruited(slot.progress) }),
      autosave: autosave && { ...autosave, progress: withoutRecruited(autosave.progress) },
      bestiary: normalizeBestiary(raw.bestiary),
    })
  }
  throw new SaveError(`No checksum rules for save schema ${version}.`)
}


function documentBody(raw: Loose): Omit<SaveDocument, 'checksum'> {
  const slotsRaw = Array.isArray(raw.slots) ? raw.slots : []
  const slots = Array.from({ length: SLOT_COUNT }, (_, index) => normalizeSlot(slotsRaw[index]))
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: normalizeSettings(raw.settings),
    progress: normalizeProgress(raw.progress),
    slots,
    autosave: normalizeSlot(raw.autosave),
    bestiary: normalizeBestiary(raw.bestiary),
  }
}

export function exportSave(document: SaveDocument): string {
  const parsed = parseDocument(document)
  return canonicalize(parsed)
}

export function importSave(text: string): SaveDocument {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new SaveError('That file is not JSON.')
  }
  return parseDocument(value)
}

function cloneBestiary(bestiary: Bestiary): Bestiary {
  return normalizeBestiary(bestiary)
}

export function withLiveState(document: SaveDocument, progress: SaveProgress, settings: SaveSettings, bestiary: Bestiary = document.bestiary): SaveDocument {
  return seal({
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: normalizeSettings(settings),
    progress: normalizeProgress(progress),
    slots: document.slots.map((slot) => (slot ? { savedAt: slot.savedAt, progress: cloneProgress(slot.progress) } : null)),
    autosave: document.autosave ? { savedAt: document.autosave.savedAt, progress: cloneProgress(document.autosave.progress) } : null,
    bestiary: cloneBestiary(bestiary),
  })
}

export function writeSlot(document: SaveDocument, index: number, now: number): SaveDocument {
  if (index < 0 || index >= SLOT_COUNT) throw new SaveError('Save slot is out of range.')
  const slots = document.slots.map((slot) => (slot ? { savedAt: slot.savedAt, progress: cloneProgress(slot.progress) } : null))
  slots[index] = { savedAt: Math.floor(now), progress: cloneProgress(document.progress) }
  return seal({
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: document.settings,
    progress: cloneProgress(document.progress),
    slots,
    autosave: document.autosave ? { savedAt: document.autosave.savedAt, progress: cloneProgress(document.autosave.progress) } : null,
    bestiary: cloneBestiary(document.bestiary),
  })
}

export function clearSlot(document: SaveDocument, index: number): SaveDocument {
  if (index < 0 || index >= SLOT_COUNT) throw new SaveError('Save slot is out of range.')
  const slots = document.slots.map((slot) => (slot ? { savedAt: slot.savedAt, progress: cloneProgress(slot.progress) } : null))
  slots[index] = null
  return seal({
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: document.settings,
    progress: cloneProgress(document.progress),
    slots,
    autosave: document.autosave ? { savedAt: document.autosave.savedAt, progress: cloneProgress(document.autosave.progress) } : null,
    bestiary: cloneBestiary(document.bestiary),
  })
}

export function stampAutosave(document: SaveDocument, now: number): SaveDocument {
  return seal({
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: document.settings,
    progress: cloneProgress(document.progress),
    slots: document.slots.map((slot) => (slot ? { savedAt: slot.savedAt, progress: cloneProgress(slot.progress) } : null)),
    autosave: { savedAt: Math.floor(now), progress: cloneProgress(document.progress) },
    bestiary: cloneBestiary(document.bestiary),
  })
}

/** Captured pre-schema keys: wallet JSON, theme id, muted flag `"1"` / `"0"`. */
export function fromLegacy(input: { walletJson: string | null; theme: string | null; muted: string | null }): SaveDocument {
  let wallet: unknown = null
  if (input.walletJson) {
    try { wallet = JSON.parse(input.walletJson) } catch { wallet = null }
  }
  return seal({
    schemaVersion: SAVE_SCHEMA_VERSION,
    settings: { ...defaultSettings(), theme: normalizeTheme(input.theme), muted: input.muted === '1' },
    progress: normalizeProgress({ ...defaultProgress(), wallet }),
    slots: Array.from({ length: SLOT_COUNT }, () => null),
    autosave: null,
    bestiary: emptyBestiary(),
  })
}

export function createMemoryAdapter(initial: Record<string, string> = {}): SaveAdapter {
  const store = new Map(Object.entries(initial))
  return {
    async get(key) { return store.has(key) ? store.get(key)! : null },
    async set(key, value) { store.set(key, value) },
    async remove(key) { store.delete(key) },
  }
}

export function createLocalStorageAdapter(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined): SaveAdapter {
  return {
    async get(key) {
      try { return storage?.getItem(key) ?? null } catch { return null }
    },
    async set(key, value) {
      try { storage?.setItem(key, value) } catch { /* private mode */ }
    },
    async remove(key) {
      try { storage?.removeItem(key) } catch { /* private mode */ }
    },
  }
}

function idbRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed'))
  })
}

export function createIndexedDbAdapter(open: () => Promise<IDBDatabase> = openSaveDatabase): SaveAdapter {
  let dbPromise: Promise<IDBDatabase> | null = null
  const db = () => { dbPromise ??= open(); return dbPromise }
  const run = async <T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const database = await db()
    const tx = database.transaction('kv', mode)
    const result = await idbRequest(op(tx.objectStore('kv')))
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
      tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
    })
    return result
  }
  return {
    async get(key) {
      const value = await run('readonly', (store) => store.get(key))
      return typeof value === 'string' ? value : null
    },
    async set(key, value) { await run('readwrite', (store) => store.put(value, key)) },
    async remove(key) { await run('readwrite', (store) => store.delete(key)) },
  }
}

export function openSaveDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') return Promise.reject(new Error('IndexedDB is unavailable'))
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('one-more', 1)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains('kv')) database.createObjectStore('kv')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB open failed'))
  })
}

/** IndexedDB when it opens, otherwise `localStorage`. */
export async function openSaveAdapter(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined = typeof localStorage === 'undefined' ? undefined : localStorage): Promise<SaveAdapter> {
  try {
    const adapter = createIndexedDbAdapter()
    await adapter.get(SAVE_KEY)
    return adapter
  } catch {
    return createLocalStorageAdapter(storage)
  }
}

async function readValid(adapter: SaveAdapter, key: string): Promise<SaveDocument | null> {
  const text = await adapter.get(key)
  if (!text) return null
  try { return importSave(text) } catch { return null }
}

/**
 * Load the save. A bad primary falls back to the last good backup, then to
 * legacy wallet/theme/mute keys, then to a fresh document. This never throws.
 */
export async function loadGame(adapter: SaveAdapter, legacy: Pick<Storage, 'getItem' | 'removeItem'> | null): Promise<LoadResult> {
  const primary = await readValid(adapter, SAVE_KEY)
  if (primary) {
    await clearLegacy(legacy)
    return { document: primary, status: 'ok', notice: '' }
  }
  const primaryText = await adapter.get(SAVE_KEY)
  const backup = await readValid(adapter, SAVE_BACKUP_KEY)
  if (backup) {
    await adapter.set(SAVE_KEY, exportSave(backup))
    await clearLegacy(legacy)
    return {
      document: backup,
      status: 'recovered-backup',
      notice: 'The save was damaged. Restored the last good backup.',
    }
  }
  const legacyDoc = legacy ? fromLegacy({
    walletJson: safeGet(legacy, LEGACY_WALLET_KEY),
    theme: safeGet(legacy, LEGACY_THEME_KEY),
    muted: safeGet(legacy, LEGACY_MUTED_KEY),
  }) : null
  const hadLegacy = !!legacy && (safeGet(legacy, LEGACY_WALLET_KEY) != null || safeGet(legacy, LEGACY_THEME_KEY) != null || safeGet(legacy, LEGACY_MUTED_KEY) != null)
  if (hadLegacy && legacyDoc) {
    await writeSave(adapter, legacyDoc)
    await clearLegacy(legacy)
    return { document: legacyDoc, status: 'migrated-legacy', notice: '' }
  }
  const fresh = freshDocument()
  if (primaryText) {
    return {
      document: fresh,
      status: 'reset',
      notice: 'The save was damaged and no backup was available. Started a new save.',
    }
  }
  return { document: fresh, status: 'ok', notice: '' }
}

function safeGet(storage: Pick<Storage, 'getItem'>, key: string): string | null {
  try { return storage.getItem(key) } catch { return null }
}

async function clearLegacy(legacy: Pick<Storage, 'removeItem'> | null) {
  if (!legacy) return
  for (const key of [LEGACY_WALLET_KEY, LEGACY_THEME_KEY, LEGACY_MUTED_KEY]) {
    try { legacy.removeItem(key) } catch { /* ignore */ }
  }
}

/** Copy the current good primary onto the backup key, then write the new document. */
export async function writeSave(adapter: SaveAdapter, document: SaveDocument): Promise<void> {
  const text = exportSave(document)
  const current = await adapter.get(SAVE_KEY)
  if (current && current !== text) {
    try {
      importSave(current)
      await adapter.set(SAVE_BACKUP_KEY, current)
    } catch { /* leave the previous backup in place */ }
  }
  await adapter.set(SAVE_KEY, text)
}

export function slotSummary(slot: SaveSlot | null, fallback: string): string {
  if (!slot) return fallback
  const yen = slot.progress.wallet.yen.toLocaleString()
  return `¥${yen} · ${slot.progress.mode} · wave ${slot.progress.wave}`
}
