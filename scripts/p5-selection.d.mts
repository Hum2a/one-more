export interface AssetPick {
  slot: string
  assetId: string
  assetIds?: string[]
  maxEdge: number
  kind?: 'art' | 'model'
  note?: string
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
export const MAX_BYTES: number
export const PERSONA_NAME_TO_SLOT: Partial<Record<string, string | null>>
export function findModelForName(name: string): { id: string; type: string; bytes: number; character: string | null; platform?: string } | null
