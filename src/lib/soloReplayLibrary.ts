import { encodeSoloReplay, makeSoloReplay, parseSoloReplay, replaySolo, SOLO_REPLAY_LIMIT, SOLO_REPLAY_FORMAT, SOLO_REPLAY_MAX_BYTES, type SoloReplay } from './soloReplay'
import type { BattleRecord } from './battleLog'
import type { BattleState } from '../engine'
const KEY = 'one-more:solo-replays-v1'
const MAX_LIBRARY_CHARS = 2_000_000
export interface ReplayStorage { getItem(key: string): string | null; setItem(key: string, value: string): void }

export interface SoloLibraryEntry { raw: string; replay?: SoloReplay; notice?: string; recordedAtMs?: number }
export function readSoloLibrary(storage: ReplayStorage): SoloLibraryEntry[] {
  try {
    const raw = storage.getItem(KEY)
    if (!raw || raw.length > MAX_LIBRARY_CHARS) return []
    const values: unknown = JSON.parse(raw)
    if (!Array.isArray(values)) return []
    return values.slice(0, SOLO_REPLAY_LIMIT).flatMap((value): SoloLibraryEntry[] => {
      if (!value || typeof value !== 'object' || Array.isArray(value) || value.format !== SOLO_REPLAY_FORMAT) return []
      const text = JSON.stringify(value)
      if (text.length > SOLO_REPLAY_MAX_BYTES) return []
      const parsed = parseSoloReplay(text)
      return parsed.ok ? [{ raw: text, replay: parsed.replay, recordedAtMs: parsed.replay.recordedAtMs }]
        : [{ raw: text, notice: parsed.notice, recordedAtMs: typeof value.recordedAtMs === 'number' ? value.recordedAtMs : undefined }]
    })
  } catch { return [] }
}
export function addSoloReplay(storage: ReplayStorage, replay: SoloReplay): boolean {
  try {
    if (!replaySolo(replay).ok) return false
    // Replace identical run or an earlier prefix of the same setup;
    // retain incompatible historical records for download on newer builds.
    const setup = JSON.stringify(replay.setup)
    const existing = readSoloLibrary(storage).filter((entry) => {
      const older = entry.replay
      if (!older) return true
      if (older.result.stateHash === replay.result.stateHash && JSON.stringify(older.setup) === setup) return false
      if (JSON.stringify(older.setup) !== setup || older.steps.length > replay.steps.length) return true
      return JSON.stringify(older.steps) !== JSON.stringify(replay.steps.slice(0, older.steps.length))
    })
    const next = [encodeSoloReplay(replay), ...existing.map((entry) => entry.raw)].slice(0, SOLO_REPLAY_LIMIT)
    while (next.join(',').length > MAX_LIBRARY_CHARS && next.length > 1) next.pop()
    storage.setItem(KEY, '[' + next.join(',') + ']')
    return true
  } catch { return false }
}
export function captureSoloReplay(storage: ReplayStorage, record: BattleRecord, battle: BattleState): boolean {
  const replay = makeSoloReplay(record, battle)
  return !!replay && addSoloReplay(storage, replay)
}
export function downloadSoloReplay(raw: string, recordedAtMs?: number): void {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'one-more-solo-replay-' + (recordedAtMs ?? Date.now()) + '.json'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
