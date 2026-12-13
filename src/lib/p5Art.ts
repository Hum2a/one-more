import { P5_ART_INDEX, PERSONA_NAME_TO_SLOT, type P5ArtSlot } from '../game/p5AssetIndex.generated'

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

function namedSlot(slot: string): P5ArtSlot | null {
  return slot in P5_ART_INDEX ? slot as P5ArtSlot : null
}

export function partySpriteSlot(defId: string): P5ArtSlot | null {
  return namedSlot(`party.${defId}.sprite`)
}

export function partyPortraitSlot(defId: string): P5ArtSlot | null {
  return namedSlot(`party.${defId}.portrait`)
}

export function partyAllOutSlot(defId: string): P5ArtSlot | null {
  return namedSlot(`party.${defId}.allOut`)
}

export function shadowArtSlot(defId: string): P5ArtSlot | null {
  return namedSlot(`shadow.${defId}`)
}

export function personaArtSlot(personaName: string | undefined | null): P5ArtSlot | null {
  if (!personaName) return null
  if (Object.prototype.hasOwnProperty.call(PERSONA_NAME_TO_SLOT, personaName)) {
    return PERSONA_NAME_TO_SLOT[personaName] ?? null
  }
  return null
}

export function resolvePartySprite(defId: string): string | null {
  return resolveArtSlot(partySpriteSlot(defId))
}

export function resolvePartyPortrait(defId: string): string | null {
  return resolveArtSlot(partyPortraitSlot(defId))
}

export function resolvePartyAllOut(defId: string): string | null {
  return resolveArtSlot(partyAllOutSlot(defId))
}

export function resolveShadowArt(defId: string): string | null {
  return resolveArtSlot(shadowArtSlot(defId))
}

export function resolvePersonaArt(personaName: string | undefined | null): string | null {
  return resolveArtSlot(personaArtSlot(personaName))
}

export function resolveUiArt(kind: 'titleBg' | 'menuBg' | 'victory' | 'battleBg'): string | null {
  return resolveArtSlot(`ui.${kind}` as P5ArtSlot)
}

/**
 * Pick All-Out art for a flash moment: prefer the given thief, then any party member with art.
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
