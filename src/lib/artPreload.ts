import type { BattleState } from '../engine'
import { resolvePartyPortrait, resolvePartySprite, resolvePersonaArt, resolveShadowArt, resolveUiArt } from './p5Art'

/** The preview and battle share this decoded-image cache; never retain DOM textures after use. */
const completed = new Set<string>()
const MAX_DECODED_URLS = 80

export function battleArtUrls(battle: Pick<BattleState, 'party' | 'enemies'>): string[] {
  return [...new Set([
    ...battle.party.flatMap((unit) => [resolvePartySprite(unit.defId), resolvePartyPortrait(unit.defId), resolvePersonaArt(unit.persona)]),
    ...battle.enemies.map((unit) => resolveShadowArt(unit.defId)),
    resolveUiArt('battleBg'),
  ].filter((url): url is string => !!url))]
}

export async function preloadImages(
  urls: readonly string[],
  load: (url: string) => Promise<void> = decodeImage,
  concurrency = 3,
): Promise<void> {
  let cursor = 0
  const work = async () => {
    while (cursor < urls.length) {
      const url = urls[cursor++]
      if (completed.has(url)) continue
      try {
        await load(url)
        completed.add(url)
        if (completed.size > MAX_DECODED_URLS) completed.delete(completed.values().next().value!)
      } catch { /* An unavailable licensed slot stays an empty frame. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), urls.length) }, work))
}

async function decodeImage(url: string): Promise<void> {
  const image = new Image()
  image.src = url
  if (typeof image.decode === 'function') await image.decode()
  else await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve()
    image.onerror = () => reject(new Error(`Image unavailable: ${url}`))
  })
}
