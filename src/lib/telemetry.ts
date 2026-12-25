/**
 * Opt-in, on-device diagnostics. Nothing is transmitted. Payloads never include
 * names, emails, save data, wallet, or raw user-agent strings.
 * See docs/telemetry.md.
 */

import { CONTENT_HASH, CONTENT_VERSION } from '../game/data'
import { LAYOUT_BREAKPOINTS } from './useLayout'
import { rendererName, type FlagSources } from './flags'

export const APP_VERSION = '1.0.0'
export const TELEMETRY_STORAGE_KEY = 'one-more:telemetry'
export const TELEMETRY_SCHEMA_VERSION = 1
export const MAX_TELEMETRY_EVENTS = 40
export const MAX_TELEMETRY_BYTES = 24_576
export const MAX_STACK_CHARS = 800
export const MAX_MESSAGE_CHARS = 240

export type DeviceClass = 'phone' | 'tablet' | 'desktop'
export type FpsBucket = '0-20' | '20-30' | '30-45' | '45-60' | '60+'
export type BattleOutcome = 'won' | 'lost' | 'escaped' | 'abandoned'

export interface TelemetryMeta {
  schemaVersion: typeof TELEMETRY_SCHEMA_VERSION
  appVersion: string
  contentVersion: string
  contentHash: string
  renderer: '2d' | '3d'
  deviceClass: DeviceClass
}

export type TelemetryEvent =
  | { name: 'session_boot' }
  | { name: 'mementos_depth'; depth: number; outcome: 'active' | 'won' | 'lost' }
  | { name: 'battle_started'; mode: string; difficulty: string }
  | { name: 'battle_finished'; mode: string; difficulty: string; outcome: BattleOutcome; fpsBucket?: FpsBucket }
  | { name: 'error'; message: string; stack?: string }

export interface StoredTelemetryEvent extends TelemetryMeta {
  name: TelemetryEvent['name']
  seq: number
  payload: Omit<TelemetryEvent, 'name'>
}

export interface BattleDebugSlice {
  seed: number
  partyIds: string[]
  enemyIds: string[]
  difficulty: string
  steps: unknown[]
  stateHash?: string
  contentVersion: string
}

export interface DebugContext {
  battle: BattleDebugSlice | null
}

const EMPTY_CONTEXT: DebugContext = { battle: null }

let seq = 0
let optedIn = false
let memoryEvents: StoredTelemetryEvent[] = []
let lastError: StoredTelemetryEvent | null = null
let debugContext: DebugContext = EMPTY_CONTEXT
let persist: Pick<Storage, 'getItem' | 'setItem'> | null = null

export function deviceClassFromWidth(width: number): DeviceClass {
  if (width <= LAYOUT_BREAKPOINTS.phoneMax) return 'phone'
  if (width <= LAYOUT_BREAKPOINTS.tabletMax) return 'tablet'
  return 'desktop'
}

export function fpsBucket(fps: number): FpsBucket {
  if (fps < 20) return '0-20'
  if (fps < 30) return '20-30'
  if (fps < 45) return '30-45'
  if (fps < 60) return '45-60'
  return '60+'
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const LONG_NUMBER = /\b\d{8,}\b/g

export function scrubText(value: string, max = MAX_MESSAGE_CHARS): string {
  return value.replace(EMAIL, '[redacted]').replace(LONG_NUMBER, '[redacted]').slice(0, max)
}

function meta(flags?: FlagSources): TelemetryMeta {
  const width = typeof window === 'undefined' ? LAYOUT_BREAKPOINTS.desktopMin : window.innerWidth
  return {
    schemaVersion: TELEMETRY_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    contentVersion: CONTENT_VERSION,
    contentHash: CONTENT_HASH,
    renderer: rendererName(flags),
    deviceClass: deviceClassFromWidth(width),
  }
}

function capEvents(events: StoredTelemetryEvent[]): StoredTelemetryEvent[] {
  let next = events.slice(-MAX_TELEMETRY_EVENTS)
  while (next.length > 1 && JSON.stringify(next).length > MAX_TELEMETRY_BYTES) next = next.slice(1)
  return next
}

function readPersisted(): StoredTelemetryEvent[] {
  if (!persist) return []
  try {
    const raw = persist.getItem(TELEMETRY_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as { events?: StoredTelemetryEvent[] }
    return Array.isArray(parsed.events) ? parsed.events : []
  } catch {
    return []
  }
}

function writePersisted(events: StoredTelemetryEvent[]) {
  if (!persist || !optedIn) return
  persist.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify({ schemaVersion: TELEMETRY_SCHEMA_VERSION, events: capEvents(events) }))
}

export function configureTelemetry(options: { optedIn: boolean; storage?: Pick<Storage, 'getItem' | 'setItem'> | null }) {
  optedIn = options.optedIn
  persist = options.storage === undefined ? (typeof localStorage === 'undefined' ? null : localStorage) : options.storage
  memoryEvents = optedIn ? readPersisted() : []
  if (memoryEvents.length) seq = Math.max(seq, ...memoryEvents.map((event) => event.seq))
  if (!optedIn && persist) {
    try { persist.setItem(TELEMETRY_STORAGE_KEY, JSON.stringify({ schemaVersion: TELEMETRY_SCHEMA_VERSION, events: [] })) } catch { /* private mode */ }
  }
}

export function isTelemetryOptedIn(): boolean {
  return optedIn
}

export function setDebugContext(next: DebugContext) {
  debugContext = next
}

export function getDebugContext(): DebugContext {
  return debugContext
}

export function recordEvent(event: TelemetryEvent, flags?: FlagSources): StoredTelemetryEvent | null {
  const stored: StoredTelemetryEvent = { ...meta(flags), name: event.name, seq: ++seq, payload: omitName(event) }
  lastError = event.name === 'error' ? stored : lastError
  if (!optedIn) return null
  memoryEvents = capEvents([...memoryEvents, stored])
  writePersisted(memoryEvents)
  return stored
}

function omitName(event: TelemetryEvent): Omit<TelemetryEvent, 'name'> {
  const { name: _name, ...rest } = event
  return rest
}

export function recordError(error: unknown, flags?: FlagSources): StoredTelemetryEvent | null {
  const err = error instanceof Error ? error : new Error(String(error))
  return recordEvent({
    name: 'error',
    message: scrubText(err.message),
    stack: err.stack ? scrubText(err.stack, MAX_STACK_CHARS) : undefined,
  }, flags)
}

export function listTelemetryEvents(): StoredTelemetryEvent[] {
  return memoryEvents.slice()
}

export const DEBUG_FORMAT = 'one-more.debug'
export const DEBUG_FORMAT_VERSION = 1

export interface DebugBundle {
  format: typeof DEBUG_FORMAT
  version: typeof DEBUG_FORMAT_VERSION
  appVersion: string
  contentVersion: string
  contentHash: string
  renderer: '2d' | '3d'
  deviceClass: DeviceClass
  optedIn: boolean
  lastError: StoredTelemetryEvent | null
  events: StoredTelemetryEvent[]
  battle: BattleDebugSlice | null
}

export function buildDebugBundle(flags?: FlagSources): DebugBundle {
  const head = meta(flags)
  return {
    format: DEBUG_FORMAT,
    version: DEBUG_FORMAT_VERSION,
    appVersion: head.appVersion,
    contentVersion: head.contentVersion,
    contentHash: head.contentHash,
    renderer: head.renderer,
    deviceClass: head.deviceClass,
    optedIn,
    lastError,
    events: optedIn ? memoryEvents.slice() : [],
    battle: debugContext.battle,
  }
}

export function debugBundleText(flags?: FlagSources): string {
  return JSON.stringify(buildDebugBundle(flags), null, 2)
}

export async function copyDebugBundle(clipboard: Pick<Clipboard, 'writeText'> | null = typeof navigator === 'undefined' ? null : navigator.clipboard): Promise<boolean> {
  const text = debugBundleText()
  try {
    if (clipboard) {
      await clipboard.writeText(text)
      return true
    }
  } catch { /* fall through */ }
  return false
}

export function resetTelemetryForTests() {
  seq = 0
  optedIn = false
  memoryEvents = []
  lastError = null
  debugContext = EMPTY_CONTEXT
  persist = null
}
