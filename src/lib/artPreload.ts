import type { BattleState } from '../engine'
import { resolvePartyPortrait, resolvePartySprite, resolvePersonaArt, resolveShadowArt, resolveUiArt } from './p5Art'

/** The preview and battle share this decoded-image cache; never retain DOM textures after use. */
const completed = new Set<string>()
const MAX_DECODED_URLS = 80
const MAX_CONCURRENT = 3
let running = 0
const queued: Array<() => void> = []
const inFlight = new Map<string, Promise<void>>()

function enqueue(url: string, load: (url: string) => Promise<void>, lowPriority: boolean): Promise<void> {
  if (completed.has(url)) return Promise.resolve()
  const pending = inFlight.get(url)
  if (pending) return pending
  const promise = new Promise<void>((resolve) => {
    const task = async () => {
      running++
      try {
        await Promise.resolve().then(() => load(url))
        completed.add(url)
        if (completed.size > MAX_DECODED_URLS) completed.delete(completed.values().next().value!)
      } catch { /* missing licensed assets keep empty frames */ }
      finally {
        running--
        inFlight.delete(url)
        resolve()
        queued.shift()?.()
      }
    }
    if (running < MAX_CONCURRENT) void task()
    else if (lowPriority) queued.push(task)
    else queued.unshift(task)
  })
  inFlight.set(url, promise)
  return promise
}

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
  lowPriority = false,
): Promise<void> {
  let cursor = 0
  const work = async () => {
    while (cursor < urls.length) {
      const url = urls[cursor++]
      await enqueue(url, load, lowPriority)
    }
  }
  await Promise.all(Array.from({ length: Math.min(Math.max(1, concurrency), urls.length) }, work))
}

async function decodeImage(url: string): Promise<void> {
  const image = new Image()
  if (typeof image.decode === 'function') {
    image.src = url
    await image.decode()
  } else {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Image unavailable'))
      image.src = url
    })
  }
}


export function nextWaveArtUrls(enemyIds: readonly string[]): string[] {
  return [...new Set(enemyIds.map(resolveShadowArt).filter((url): url is string => !!url))]
}
