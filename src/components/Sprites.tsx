import { P5ArtImage } from './P5ArtImage'
import { resolvePartyPortrait, resolvePartySprite, resolvePersonaArt, resolveShadowArt } from '../lib/p5Art'

/** Battle sprite or menu portrait. Both are licensed files; a missing file is an empty frame. */
export function ThiefSprite({ defId, variant = 'sprite' }: { defId: string; variant?: 'sprite' | 'portrait' }) {
  const portrait = variant === 'portrait'
  const src = portrait ? resolvePartyPortrait(defId) : resolvePartySprite(defId)
  return (
    <P5ArtImage
      src={src}
      className="sprite-img"
      loading={portrait ? 'lazy' : 'eager'}
      fetchPriority={portrait ? 'low' : 'auto'}
    />
  )
}

export function ShadowSprite({ defId }: { defId: string }) {
  return <P5ArtImage src={resolveShadowArt(defId)} className="sprite-img" loading="eager" />
}

/** Persona apparition still. Unmapped Personas (no file in the manifest) stay an empty frame. */
export function PersonaApparition({ name }: { name: string }) {
  return <P5ArtImage src={resolvePersonaArt(name)} className="apparition-img" loading="eager" />
}
