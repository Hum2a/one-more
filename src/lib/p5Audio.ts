import { P5_AUDIO_INDEX, P5_MESH_INDEX, P5_TEXTURE_INDEX, type P5AudioSlot, type P5MeshSlot, type P5TextureSlot } from '../game/p5AssetIndex.generated'
import { publicAssetUrl } from './p5Art'

export function resolveAudioSlot(slot: P5AudioSlot | null | undefined): string | null {
  if (!slot) return null
  const path = P5_AUDIO_INDEX[slot]
  if (!path) return null
  return publicAssetUrl(path)
}

export function resolveMeshSlot(slot: P5MeshSlot | null | undefined): string | null {
  if (!slot) return null
  const path = P5_MESH_INDEX[slot]
  if (!path) return null
  return publicAssetUrl(path)
}

export function resolveTextureSlot(slot: P5TextureSlot | null | undefined): string | null {
  if (!slot) return null
  const path = P5_TEXTURE_INDEX[slot]
  if (!path) return null
  return publicAssetUrl(path)
}

export function filledAudioSlots(): { slot: P5AudioSlot; url: string }[] {
  const filled: { slot: P5AudioSlot; url: string }[] = []
  for (const slot of Object.keys(P5_AUDIO_INDEX) as P5AudioSlot[]) {
    const url = resolveAudioSlot(slot)
    if (url) filled.push({ slot, url })
  }
  return filled
}
