/**
 * One More! slots → @hum2a/persona5-assets manifest ids.
 *
 * 2D stills first. Roster characters with no still but a model zip are pulled
 * at build time; a real image inside the zip becomes the WebP still. The
 * in-game roster only includes Personas that have a still or a usable zip —
 * never a stand-in (Alice Hiiragi is not a Persona; Joker/Pixie showtime is
 * not Pixie). Zorro has no still or zip; Mona uses Mercurius concept art.
 */

import { list } from '@hum2a/persona5-assets'
import { normalizeName } from './p5-model-still.mjs'

/** @typedef {{ slot: string, assetId: string, maxEdge: number, kind?: 'art' | 'model', note?: string }} AssetPick */

/** Cloudflare Workers static asset per-file limit. Source files above this are skipped. */
export const MAX_BYTES = 25 * 1024 * 1024

/** @type {AssetPick[]} */
export const ART_SELECTION = [
  // —— Battle sprites (standing full-body renders) ——
  { slot: 'party.joker.sprite', assetId: 'art-spin-offs-persona-5-dancing-in-starlight-characters-p5d-the-protagonist-phantom-thief-costume', maxEdge: 640, note: 'Joker standing Phantom Thief' },
  { slot: 'party.skull.sprite', assetId: 'art-spin-offs-persona-5-dancing-in-starlight-characters-p5d-ryuji-sakamoto-phantom-thief-costume', maxEdge: 640, note: 'Skull standing Phantom Thief' },
  { slot: 'party.panther.sprite', assetId: 'art-spin-offs-persona-5-dancing-in-starlight-characters-p5d-ann-takamaki-phantom-thief-costume', maxEdge: 640, note: 'Panther standing Phantom Thief' },
  { slot: 'party.mona.sprite', assetId: 'art-spin-offs-persona-5-dancing-in-starlight-characters-p5d-morgana-phantom-thief-costume', maxEdge: 640, note: 'Mona standing Phantom Thief' },
  { slot: 'party.fox.sprite', assetId: 'art-spin-offs-persona-5-dancing-in-starlight-characters-p5d-yusuke-kitagawa-phantom-thief-costume', maxEdge: 640, note: 'Fox standing Phantom Thief' },
  { slot: 'party.queen.sprite', assetId: 'art-spin-offs-persona-5-strikers-characters-p5s-makoto-niijima-phantom-thief', maxEdge: 640, note: 'Queen Phantom Thief render' },
  { slot: 'party.noir.sprite', assetId: 'art-spin-offs-persona-5-dancing-in-starlight-characters-p5d-haru-okumura-phantom-thief-outfit', maxEdge: 640, note: 'Noir standing Phantom Thief' },
  { slot: 'party.crow.sprite', assetId: 'art-persona-5-royal-characters-goro-akechi-crow-art-p5r-goro-akechi-phantom-thief', maxEdge: 640, note: 'Crow Phantom Thief full body' },

  // —— Party portraits (phantom-thief / masked busts) ——
  { slot: 'party.joker.portrait', assetId: 'art-persona-5-characters-joker-protagonist-portraits-p5-hero-masked-portrait', maxEdge: 512, note: 'Joker masked portrait' },
  { slot: 'party.skull.portrait', assetId: 'art-persona-5-characters-ryuji-sakamoto-skull-portraits-p5-portrait-of-ryuji-s-phantom-thief-outfit', maxEdge: 512, note: 'Skull phantom thief portrait' },
  { slot: 'party.panther.portrait', assetId: 'art-persona-5-characters-ann-takamaki-panther-portraits-p5-portrait-of-anne-takamaki-s-phantom-thief-outfit', maxEdge: 512, note: 'Panther phantom thief portrait' },
  { slot: 'party.mona.portrait', assetId: 'art-persona-5-characters-morgana-mona-portraits-p5-portrait-of-morgana-smiling', maxEdge: 512, note: 'Mona portrait' },
  { slot: 'party.fox.portrait', assetId: 'art-persona-5-characters-yusuke-kitagawa-fox-portraits-p5-portrait-of-yusuke-kitagawa-s-phantom-thief-outfit', maxEdge: 512, note: 'Fox phantom thief portrait' },
  { slot: 'party.queen.portrait', assetId: 'art-persona-5-characters-makoto-niijima-queen-portraits-p5-portrait-of-makoto-nijima-s-phantom-thief-outift', maxEdge: 512, note: 'Queen phantom thief portrait' },
  { slot: 'party.noir.portrait', assetId: 'art-persona-5-characters-haru-okumura-noir-portraits-p5-portrait-of-haru-okumura-s-phantom-thief-outfit', maxEdge: 512, note: 'Noir phantom thief portrait' },
  { slot: 'party.crow.portrait', assetId: 'art-persona-5-royal-characters-goro-akechi-crow-portraits-goro-black-mask-portrait', maxEdge: 512, note: 'Crow black-mask portrait' },

  // —— All-Out Attack finish cards ——
  // Desktop All-Out frame is min(86vw, 960px). 1920 stays sharp at 2× DPR. Build-time only.
  { slot: 'party.joker.allOut', assetId: 'art-persona-5-characters-joker-protagonist-all-out-and-finishing-touch-persona-5-all-out-attack-protagonist', maxEdge: 1920, note: 'Joker All-Out' },
  { slot: 'party.skull.allOut', assetId: 'art-persona-5-characters-ryuji-sakamoto-skull-all-out-and-finishing-touch-ryuji-all-out', maxEdge: 1920, note: 'Skull All-Out' },
  { slot: 'party.panther.allOut', assetId: 'art-persona-5-characters-ann-takamaki-panther-all-out-and-finishing-touch-ann-all-out', maxEdge: 1920, note: 'Panther All-Out' },
  { slot: 'party.mona.allOut', assetId: 'art-persona-5-characters-morgana-mona-all-out-and-finishing-touch-morgana-all-out', maxEdge: 1920, note: 'Mona All-Out' },
  { slot: 'party.fox.allOut', assetId: 'art-persona-5-characters-yusuke-kitagawa-fox-all-out-and-finishing-touch-yusuke-all-out', maxEdge: 1920, note: 'Fox All-Out' },
  { slot: 'party.queen.allOut', assetId: 'art-persona-5-characters-makoto-niijima-queen-all-out-and-finishing-touch-makoto-all-out', maxEdge: 1920, note: 'Queen All-Out' },
  { slot: 'party.noir.allOut', assetId: 'art-persona-5-characters-haru-okumura-noir-all-out-and-finishing-touch-haru-all-out', maxEdge: 1920, note: 'Noir All-Out' },
  { slot: 'party.crow.allOut', assetId: 'art-persona-5-characters-goro-akechi-crow-all-out-and-finishing-touch-akechi-all-out', maxEdge: 1920, note: 'Crow All-Out' },

  // —— Party Personas (apparition stills that exist in the manifest) ——
  { slot: 'persona.arsene', assetId: 'art-persona-5-personas-arsene', maxEdge: 720, note: 'Arsène' },
  { slot: 'persona.captain-kidd', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-p5s-captainkidd', maxEdge: 720, note: 'Captain Kidd' },
  { slot: 'persona.carmen', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-p5s-carmen', maxEdge: 720, note: 'Carmen' },
  { slot: 'persona.goemon', assetId: 'art-persona-5-personas-p5-goemon', maxEdge: 720, note: 'Goemon' },
  { slot: 'persona.johanna', assetId: 'art-persona-5-personas-p5-johanna', maxEdge: 720, note: 'Johanna' },
  { slot: 'persona.milady', assetId: 'art-persona-5-personas-p5milady', maxEdge: 720, note: 'Milady' },
  { slot: 'persona.robin-hood', assetId: 'art-persona-5-personas-robin-hood-official-art', maxEdge: 720, note: 'Robin Hood' },
  { slot: 'persona.mercurius', assetId: 'art-persona-5-personas-mecurius-concept-art-p5', maxEdge: 720, note: 'Mercurius (Zorro’s Magician evolution; closest licensed still)' },

  // —— Roster Personas with 2D stills (battle + recruit use shadow.* slots) ——
  { slot: 'shadow.cendrillon', assetId: 'art-persona-5-royal-personas-p5rcendrillon', maxEdge: 720, note: 'Cendrillon' },
  { slot: 'shadow.diego', assetId: 'art-persona-5-royal-personas-diego', maxEdge: 640, note: 'Diego' },
  { slot: 'shadow.gorokichi', assetId: 'art-persona-5-royal-personas-p5rgorokichi', maxEdge: 720, note: 'Gorokichi' },
  { slot: 'shadow.lucy', assetId: 'art-persona-5-royal-personas-lucyp5r', maxEdge: 720, note: 'Lucy' },
  { slot: 'shadow.loki', assetId: 'art-persona-5-personas-loki-p5', maxEdge: 720, note: 'Loki' },
  { slot: 'shadow.necronomicon', assetId: 'art-persona-5-personas-p5-necronomicon', maxEdge: 720, note: 'Necronomicon' },
  { slot: 'shadow.fafnir', assetId: 'art-persona-5-royal-personas-fafnir', maxEdge: 720, note: 'Fafnir' },
  { slot: 'shadow.hereward', assetId: 'art-persona-5-royal-personas-hereward-awakened', maxEdge: 720, note: 'Hereward' },
  { slot: 'shadow.lucifer', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-lucifer-p5s', maxEdge: 720, note: 'Lucifer' },
  { slot: 'shadow.celestine', assetId: 'art-persona-5-royal-personas-p5rcelestine', maxEdge: 720, note: 'Celestine' },
  { slot: 'shadow.pandora', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-p5s-pandora', maxEdge: 720, note: 'Pandora' },
  { slot: 'shadow.valjean', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-p5s-valjean', maxEdge: 720, note: 'Valjean' },
  { slot: 'shadow.ella', assetId: 'art-persona-5-royal-personas-p5r-ella', maxEdge: 720, note: 'Ella' },
  { slot: 'shadow.satanael', assetId: 'art-persona-5-personas-satanael', maxEdge: 720, note: 'Satanael' },

  // —— UI moments ——
  // Title source is 1080×1920. The desktop panel's long edge is 960 CSS px, so 1920 is the 2× pull.
  // Menu art is already under 1280 on its long edge. Victory is at most ~460 CSS px wide.
  // Arena backdrop covers a desktop stage; 2560 keeps a ~16:9 cover sharp near 2× (source is 4096×2304).
  { slot: 'ui.titleBg', assetId: 'art-spin-offs-persona-5-strikers-wallpapers-p5s-wallpaper-joker-sp', maxEdge: 1920, note: 'Portrait phone wallpaper for title' },
  { slot: 'ui.menuBg', assetId: 'art-persona-5-key-visuals-and-promo-phantom-thieves-of-heart-group-2-p5', maxEdge: 1280, note: 'Phantom Thieves group key art' },
  { slot: 'ui.victory', assetId: 'art-persona-5-characters-joker-protagonist-all-out-and-finishing-touch-joker-finishingtouch', maxEdge: 1280, note: 'Joker Finishing Touch / victory' },
  { slot: 'ui.battleBg', assetId: 'art-persona-5-promotional-and-seasonal-art-p5-stylizedtokyoskylinenight', maxEdge: 2560, note: 'Night city backdrop for the arena' },
]

/**
 * Roster characters with no 2D still. `names` match a model entry's character field exactly.
 */
export const MODEL_TARGETS = [
  { slot: 'shadow.slime', names: ['Slime'], personaNames: ['Slime'] },
  { slot: 'shadow.jack-frost', names: ['Jack Frost'], personaNames: ['Jack Frost'] },
  { slot: 'shadow.mothman', names: ['Mothman'], personaNames: ['Mothman'] },
  { slot: 'shadow.black-frost', names: ['Black Frost'], personaNames: ['Black Frost'] },
  { slot: 'shadow.quetzalcoatl', names: ['Quetzalcoatl'], personaNames: ['Quetzalcoatl'] },
  { slot: 'shadow.satan', names: ['Satan'], personaNames: ['Satan'] },
]

function modelHitsForName(name) {
  const want = normalizeName(name)
  if (!want) return []
  const hits = list({ type: 'model' }).filter((entry) => {
    if (!entry || entry.bytes > MAX_BYTES || entry.bytes <= 0) return false
    return normalizeName(entry.character) === want
  })
  const platformScore = (platform) => (platform === 'PC' ? 3 : platform === 'PS4' ? 2 : 1)
  hits.sort((a, b) => platformScore(b.platform) - platformScore(a.platform) || b.bytes - a.bytes)
  return hits
}

/**
 * Best model zip for a display name, or null. Exact character match only —
 * "Alice" must not pick Alice Hiiragi.
 * @param {string} name
 */
export function findModelForName(name) {
  return modelHitsForName(name)[0] ?? null
}

function modelPickForTarget(target) {
  for (const name of target.names) {
    const hits = modelHitsForName(name)
    if (hits.length) {
      return {
        slot: target.slot,
        assetId: hits[0].id,
        assetIds: hits.map((entry) => entry.id),
        maxEdge: 640,
        kind: 'model',
        note: `${name} model zip → still from a real file inside`,
      }
    }
  }
  return null
}

/** @type {AssetPick[]} */
export const MODEL_SELECTION = MODEL_TARGETS.map(modelPickForTarget).filter(Boolean)

const usedAssetIds = new Set(ART_SELECTION.map((pick) => pick.assetId))
export const MODEL_SELECTION_UNIQUE = MODEL_SELECTION.filter((pick) => {
  if (usedAssetIds.has(pick.assetId)) return false
  usedAssetIds.add(pick.assetId)
  return true
})

/** @type {AssetPick[]} */
export const SELECTION = [
  ...ART_SELECTION.map((pick) => ({ ...pick, kind: pick.kind ?? 'art' })),
  ...MODEL_SELECTION_UNIQUE,
]

const personaSlots = {
  'Arsène': 'persona.arsene',
  Arsene: 'persona.arsene',
  'Captain Kidd': 'persona.captain-kidd',
  Carmen: 'persona.carmen',
  Mercurius: 'persona.mercurius',
  Goemon: 'persona.goemon',
  Johanna: 'persona.johanna',
  Milady: 'persona.milady',
  'Robin Hood': 'persona.robin-hood',
  Cendrillon: 'shadow.cendrillon',
  Diego: 'shadow.diego',
  Gorokichi: 'shadow.gorokichi',
  Lucy: 'shadow.lucy',
  Loki: 'shadow.loki',
  Necronomicon: 'shadow.necronomicon',
  Fafnir: 'shadow.fafnir',
  Hereward: 'shadow.hereward',
  Lucifer: 'shadow.lucifer',
  Celestine: 'shadow.celestine',
  Pandora: 'shadow.pandora',
  Valjean: 'shadow.valjean',
  Ella: 'shadow.ella',
  Satanael: 'shadow.satanael',
}

const selectedSlots = new Set(SELECTION.map((pick) => pick.slot))
for (const target of MODEL_TARGETS) {
  if (!selectedSlots.has(target.slot)) continue
  for (const name of target.personaNames ?? []) personaSlots[name] = target.slot
}

/** Persona display name → slot. Every in-game Persona maps to a real still or zip. */
export const PERSONA_NAME_TO_SLOT = personaSlots
