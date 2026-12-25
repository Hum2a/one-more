/**
 * Typed runtime feature flags. Defaults are safe (off). Overrides, in order:
 * environment (`VITE_FLAG_*`) → localStorage → URL query.
 * There is no remote flag file and no Cloudflare preview Worker; see
 * docs/adr/0002-staging-and-preview.md and docs/feature-flags.md.
 */

export const FLAG_IDS = ['renderer3d', 'multiplayer', 'cloudSync'] as const
export type FlagId = (typeof FLAG_IDS)[number]

export const FLAG_DEFAULTS: Record<FlagId, boolean> = {
  renderer3d: false,
  multiplayer: false,
  cloudSync: false,
}

export const FLAG_STORAGE_KEY = 'one-more:flags'

export type FlagEnv = Record<string, string | boolean | undefined>

export interface FlagSources {
  env?: FlagEnv
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  search?: string
}

function parseBool(value: unknown): boolean | undefined {
  if (value === true || value === 1) return true
  if (value === false || value === 0) return false
  if (typeof value !== 'string') return undefined
  const text = value.trim().toLowerCase()
  if (text === '1' || text === 'true' || text === 'on' || text === 'yes') return true
  if (text === '0' || text === 'false' || text === 'off' || text === 'no') return false
  return undefined
}

export function isFlagId(value: string): value is FlagId {
  return (FLAG_IDS as readonly string[]).includes(value)
}

function envKey(id: FlagId): string {
  return `VITE_FLAG_${id.replace(/[A-Z]/g, (ch) => `_${ch}`).toUpperCase()}`
}

function readEnv(env: FlagEnv | undefined, id: FlagId): boolean | undefined {
  if (!env) return undefined
  return parseBool(env[envKey(id)] ?? env[`VITE_FLAG_${id.toUpperCase()}`])
}

function readStorage(storage: FlagSources['storage'], id: FlagId): boolean | undefined {
  if (!storage) return undefined
  try {
    const raw = storage.getItem(FLAG_STORAGE_KEY)
    if (!raw) return undefined
    const parsed = JSON.parse(raw) as Record<string, unknown>
    if (!parsed || typeof parsed !== 'object') return undefined
    return parseBool(parsed[id])
  } catch {
    return undefined
  }
}

function readSearch(search: string | undefined, id: FlagId): boolean | undefined {
  if (!search) return undefined
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  if (id === 'renderer3d') {
    const renderer = params.get('renderer')
    if (renderer === '3d') return true
    if (renderer === '2d') return false
  }
  const direct = params.get(`flag.${id}`)
  if (direct != null) return parseBool(direct) ?? true
  const list = params.get('flags')
  if (!list) return undefined
  const tokens = list.split(/[+,]/).map((token) => token.trim()).filter(Boolean)
  if (tokens.includes(id)) return true
  if (tokens.includes(`-${id}`) || tokens.includes(`no-${id}`)) return false
  return undefined
}

export function resolveFlags(sources: FlagSources = {}): Record<FlagId, boolean> {
  const flags = { ...FLAG_DEFAULTS }
  for (const id of FLAG_IDS) {
    const fromEnv = readEnv(sources.env, id)
    if (fromEnv !== undefined) flags[id] = fromEnv
    const fromStorage = readStorage(sources.storage, id)
    if (fromStorage !== undefined) flags[id] = fromStorage
    const fromSearch = readSearch(sources.search, id)
    if (fromSearch !== undefined) flags[id] = fromSearch
  }
  return flags
}

function viteEnv(): FlagEnv {
  try {
    return import.meta.env as FlagEnv
  } catch {
    return {}
  }
}

export function readFlags(): Record<FlagId, boolean> {
  const storage = typeof localStorage === 'undefined' ? null : localStorage
  const search = typeof window === 'undefined' ? '' : window.location.search
  return resolveFlags({ env: viteEnv(), storage, search })
}

export function isFlagOn(id: FlagId, sources?: FlagSources): boolean {
  return (sources ? resolveFlags(sources) : readFlags())[id]
}

export function writeFlagOverride(id: FlagId, value: boolean, storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof localStorage === 'undefined' ? null : localStorage) {
  if (!storage) return
  let current: Record<string, unknown> = {}
  try {
    const raw = storage.getItem(FLAG_STORAGE_KEY)
    if (raw) current = JSON.parse(raw) as Record<string, unknown>
  } catch {
    current = {}
  }
  current[id] = value
  storage.setItem(FLAG_STORAGE_KEY, JSON.stringify(current))
}

export function rendererName(sources?: FlagSources): '2d' | '3d' {
  return isFlagOn('renderer3d', sources) ? '3d' : '2d'
}
