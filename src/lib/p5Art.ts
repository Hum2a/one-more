import { P5_ART_INDEX, type P5ArtSlot } from '../game/p5AssetIndex.generated'

const PERSONA_NAME_SLOT: Record<string, P5ArtSlot | null> = {
  'Arsène': 'persona.arsene',
  Arsene: 'persona.arsene',
  'Captain Kidd': 'persona.captain-kidd',
  Carmen: 'persona.carmen',
  Zorro: null,
  Goemon: 'persona.goemon',
  Johanna: 'persona.johanna',
  Milady: 'persona.milady',
  'Robin Hood': 'persona.robin-hood',
}

/** Build a URL for a public/ asset, honouring Vite BASE_PATH. */
export function publicAssetUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/'
  const trimmed = relativePath.replace(/^\/+/, '')
  return `${base.endsWith('/') ? base : `${base}/`}${trimmed}`
}

/** Resolve a curated slot to a public URL, or null when that art was not pulled. */
export function resolveArtSlot(slot: P5ArtSlot | null | undefined): string | null {
  if (!slot) return null
  const path = P5_ART_INDEX[slot]
  if (!path) return null
  return publicAssetUrl(path)
}

export function partyPortraitSlot(defId: string): P5ArtSlot | null {
  const slot = `party.${defId}.portrait` as P5ArtSlot
  return slot in P5_ART_INDEX ? slot : null
}

export function partyAllOutSlot(defId: string): P5ArtSlot | null {
  const slot = `party.${defId}.allOut` as P5ArtSlot
  return slot in P5_ART_INDEX ? slot : null
}

export function personaArtSlot(personaName: string | undefined | null): P5ArtSlot | null {
  if (!personaName) return null
  if (Object.prototype.hasOwnProperty.call(PERSONA_NAME_SLOT, personaName)) {
    return PERSONA_NAME_SLOT[personaName] ?? null
  }
  return null
}

export function resolvePartyPortrait(defId: string): string | null {
  return resolveArtSlot(partyPortraitSlot(defId))
}

export function resolvePartyAllOut(defId: string): string | null {
  return resolveArtSlot(partyAllOutSlot(defId))
}

export function resolvePersonaArt(personaName: string | undefined | null): string | null {
  return resolveArtSlot(personaArtSlot(personaName))
}

export function resolveUiArt(kind: 'titleBg' | 'menuBg' | 'victory'): string | null {
  return resolveArtSlot(`ui.${kind}` as P5ArtSlot)
}

/**
 * Pick All-Out art for a flash moment: prefer the given thief, then Joker, then any party member with art.
 */
export function resolveAllOutArt(preferredDefIds: string[]): string | null {
  for (const id of preferredDefIds) {
    const url = resolvePartyAllOut(id)
    if (url) return url
  }
  for (const key of Object.keys(P5_ART_INDEX) as P5ArtSlot[]) {
    if (key.endsWith('.allOut')) {
      const url = resolveArtSlot(key)
      if (url) return url
    }
  }
  return null
}
