export interface AssetPick {
  slot: string
  assetId: string
  maxEdge: number
  note?: string
}

export const SELECTION: AssetPick[]
export const MAX_BYTES: number
export const PERSONA_NAME_TO_SLOT: Partial<Record<string, string | null>>
