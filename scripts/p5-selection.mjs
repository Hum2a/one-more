/**
 * One More! slots → @hum2a/persona5-assets manifest ids.
 *
 * Chosen with list()/find() against manifest 2.0.0 (art only, never models).
 * Standing Phantom Thief cutouts are the battle sprites. Mainline portraits
 * stay the busts. All-Out cards, Persona stills, and UI backgrounds are the
 * matching official files under the 25 MiB source cap.
 *
 * No 2D file in the manifest (empty frame, not a drawn character):
 * - Persona Zorro
 * - Recruited Personas Pixie, Jack-o'-Lantern, Silky, Berith, Archangel
 * - Every Shadow in the roster (Pixie through The Reaper). Jack Frost and a
 *   few other demons exist only as model zips, which this app does not pull
 *   or rasterise. Alice Hiiragi and the Joker/Pixie showtime are different
 *   pictures, so they are not used as stand-ins.
 */

/** @typedef {{ slot: string, assetId: string, maxEdge: number, note?: string }} AssetPick */

/** @type {AssetPick[]} */
export const SELECTION = [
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
  { slot: 'party.joker.allOut', assetId: 'art-persona-5-characters-joker-protagonist-all-out-and-finishing-touch-persona-5-all-out-attack-protagonist', maxEdge: 1280, note: 'Joker All-Out' },
  { slot: 'party.skull.allOut', assetId: 'art-persona-5-characters-ryuji-sakamoto-skull-all-out-and-finishing-touch-ryuji-all-out', maxEdge: 1280, note: 'Skull All-Out' },
  { slot: 'party.panther.allOut', assetId: 'art-persona-5-characters-ann-takamaki-panther-all-out-and-finishing-touch-ann-all-out', maxEdge: 1280, note: 'Panther All-Out' },
  { slot: 'party.mona.allOut', assetId: 'art-persona-5-characters-morgana-mona-all-out-and-finishing-touch-morgana-all-out', maxEdge: 1280, note: 'Mona All-Out' },
  { slot: 'party.fox.allOut', assetId: 'art-persona-5-characters-yusuke-kitagawa-fox-all-out-and-finishing-touch-yusuke-all-out', maxEdge: 1280, note: 'Fox All-Out' },
  { slot: 'party.queen.allOut', assetId: 'art-persona-5-characters-makoto-niijima-queen-all-out-and-finishing-touch-makoto-all-out', maxEdge: 1280, note: 'Queen All-Out' },
  { slot: 'party.noir.allOut', assetId: 'art-persona-5-characters-haru-okumura-noir-all-out-and-finishing-touch-haru-all-out', maxEdge: 1280, note: 'Noir All-Out' },
  { slot: 'party.crow.allOut', assetId: 'art-persona-5-characters-goro-akechi-crow-all-out-and-finishing-touch-akechi-all-out', maxEdge: 1280, note: 'Crow All-Out' },

  // —— Party Personas (apparition stills that exist in the manifest) ——
  { slot: 'persona.arsene', assetId: 'art-persona-5-personas-arsene', maxEdge: 720, note: 'Arsène' },
  { slot: 'persona.captain-kidd', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-p5s-captainkidd', maxEdge: 720, note: 'Captain Kidd' },
  { slot: 'persona.carmen', assetId: 'art-spin-offs-persona-5-strikers-other-official-images-p5s-carmen', maxEdge: 720, note: 'Carmen' },
  { slot: 'persona.goemon', assetId: 'art-persona-5-personas-p5-goemon', maxEdge: 720, note: 'Goemon' },
  { slot: 'persona.johanna', assetId: 'art-persona-5-personas-p5-johanna', maxEdge: 720, note: 'Johanna' },
  { slot: 'persona.milady', assetId: 'art-persona-5-personas-p5milady', maxEdge: 720, note: 'Milady' },
  { slot: 'persona.robin-hood', assetId: 'art-persona-5-personas-robin-hood-official-art', maxEdge: 720, note: 'Robin Hood' },

  // —— UI moments ——
  { slot: 'ui.titleBg', assetId: 'art-spin-offs-persona-5-strikers-wallpapers-p5s-wallpaper-joker-sp', maxEdge: 1280, note: 'Portrait phone wallpaper for title' },
  { slot: 'ui.menuBg', assetId: 'art-persona-5-key-visuals-and-promo-phantom-thieves-of-heart-group-2-p5', maxEdge: 1280, note: 'Phantom Thieves group key art' },
  { slot: 'ui.victory', assetId: 'art-persona-5-characters-joker-protagonist-all-out-and-finishing-touch-joker-finishingtouch', maxEdge: 1280, note: 'Joker Finishing Touch / victory' },
  { slot: 'ui.battleBg', assetId: 'art-persona-5-promotional-and-seasonal-art-p5-stylizedtokyoskylinenight', maxEdge: 1280, note: 'Night city backdrop for the arena' },
]

/** Cloudflare Workers static asset per-file limit. Source files above this are skipped. */
export const MAX_BYTES = 25 * 1024 * 1024

/** Persona display name → slot. null means the manifest has no matching still. */
export const PERSONA_NAME_TO_SLOT = {
  'Arsène': 'persona.arsene',
  Arsene: 'persona.arsene',
  'Captain Kidd': 'persona.captain-kidd',
  Carmen: 'persona.carmen',
  Zorro: null,
  Goemon: 'persona.goemon',
  Johanna: 'persona.johanna',
  Milady: 'persona.milady',
  'Robin Hood': 'persona.robin-hood',
  Pixie: null,
  "Jack-o'-Lantern": null,
  Silky: null,
  Berith: null,
  Archangel: null,
}
