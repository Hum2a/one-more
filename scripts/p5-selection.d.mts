export interface AssetPick {
  slot: string
  assetId: string
  assetIds?: string[]
  maxEdge: number
  kind?: 'art' | 'model' | 'mesh' | 'audio' | 'texture'
  note?: string
  aliases?: string[]
  bus?: string
  loop?: boolean
  layer?: string
  required?: boolean
}

export interface ModelTarget {
  slot: string
  names: string[]
  personaNames?: string[]
}

export const ART_SELECTION: AssetPick[]
export const MODEL_TARGETS: ModelTarget[]
export const MODEL_SELECTION: AssetPick[]
export const MODEL_SELECTION_UNIQUE: AssetPick[]
export const SELECTION: AssetPick[]
export const AUDIO_SELECTION: AssetPick[]
export const MESH_SELECTION: AssetPick[]
export const TEXTURE_SELECTION: AssetPick[]
export const MESH_TARGETS: { slot: string; names: string[] }[]
export const CATEGORY_REQUIRED: Record<'art' | 'model' | 'mesh' | 'audio' | 'texture', boolean>
export const AUDIO_EXTS: string[]
export const MUSIC_STATES: string[]
export const MUSIC_LAYERS: string[]
export const OPTIONAL_SELECTION: AssetPick[]
export const MAX_BYTES: number
export const PERSONA_NAME_TO_SLOT: Partial<Record<string, string | null>>
export function findModelForName(name: string): { id: string; type: string; bytes: number; character: string | null; platform?: string } | null
export function listAudioEntries(): { id: string; type: string; bytes: number; filename: string; path: string }[]
export function resolveAudioEntry(pick: { slot: string; assetId?: string; aliases?: string[] }): { id: string; filename: string } | null
