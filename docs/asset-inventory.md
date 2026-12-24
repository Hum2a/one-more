# Asset inventory — `@hum2a/persona5-assets`

Catalogue read from the package manifest shipped with `@hum2a/persona5-assets@2.0.0` (`manifest.json`, `generatedAt` 2026-12-12T12:35:07.464Z, `count` 1418). That file is what `list()` and `find()` query. It stores ids, paths, filenames, byte sizes, image dimensions, platforms and checksums. It does not contain image, model, audio or zip bytes.

No asset file was downloaded, extracted or copied for this inventory. The licence key was not read or printed. `public/p5/` and `.p5-cache/` stay gitignored.

The manifest declares exactly two asset types: `art` (1347) and `model` (71). There is no audio type, no texture type and no UI-sprite type. Two non-media sidecars are listed in `extraFiles`: `assets/art/MANIFEST.csv` and `assets/art/README.txt`.

Rough totals: art about 782 MB, model zips about 257 MB.

## How names are shaped

- **Id.** Lowercase, hyphenated, prefixed with the type: `art-…` or `models-…`. The rest follows the storage path. `find(id)` is an exact id lookup.
- **Path.** Forward slashes. Art lives under `assets/art/<game>/…` (spin-offs are `assets/art/Spin-offs/<title>/…`). Models live under `assets/models/<game (platform)>/<filename>`.
- **Art filename.** Original image name. Extensions in this catalogue: `.png` (1208), `.jpg` (129), `.jpeg` (10). Every art entry has `width` and `height`. Longest edge: 92 under 512 px, 905 from 512 to 1279, 225 from 1280 to 2559, 125 at 2560 or above. None of the art files exceed 25 MB.
- **Model filename.** Always `.zip`. Typical shapes are `<Category> - <Character>.zip` and `<Character> - <Outfit>.zip`. Each model entry has `platform` (`PS3` 19, `PS4` 18, `Vita` 21, `PC` 11, `Switch` 2) and `character`. Twenty-one dancing outfits also set `outfit`. The manifest does not say what is inside the zip (mesh, skeleton, animation or texture).
- **Character match.** `scripts/p5-selection.mjs` picks a model only when `character` matches the requested name exactly (after light normalisation). Category spelling is not used for that match.

Games present: Persona 5 (565 art, 36 models), Persona 5 Royal (473 art, 10 models), Persona 5 Dancing in Starlight (146 art, 21 models), Persona 5 Strikers (108 art), Persona 5 Tactica (40 art, 4 models), Persona 5 The Phantom X (15 art).

## Tags

Each category below is tagged with one or more of:

- **used today** — at least one id is in `scripts/p5-selection.mjs` (`ART_SELECTION` or `MODEL_SELECTION`).
- **usable for 3D** — a zip that could feed a mesh or an environment, once the contents are known.
- **usable for audio** — an audio file or an audio category. Nothing in this catalogue qualifies.
- **not usable** — cannot feed 3D geometry or audio. 2D stills can still be billboards later; that is not a mesh.

`scripts/p5-selection.mjs` references 56 ids (50 art, 6 model zips). Model slots are turned into WebP stills from an image already inside the zip. The repo does not load a mesh.

## Art categories (2D)

| Category | Count | Formats | Rough size | Referenced today | Tags |
| --- | --- | --- | --- | --- | --- |
| Portraits | 621 | png, jpg | 133 MB, mostly under 1 MB | 8 | used today, not usable (2D) |
| Characters | 254 | png, jpg, jpeg | 74 MB, up to about 3 MB | 7 | used today, not usable (2D) |
| Cut-ins | 111 | png | 29 MB | 0 | not usable (2D) |
| Concept Art and Artbook | 73 | png, jpg, jpeg | 75 MB, up to about 7 MB | 0 | not usable (2D) |
| Personas | 64 | png, jpg | 97 MB, up to about 7 MB | 17 | used today, not usable (2D) |
| Art | 48 | png, jpg | 129 MB, up to about 10 MB | 1 | used today, not usable (2D) |
| Key Visuals and Promo | 44 | png, jpg | 68 MB, up to about 9 MB | 1 | used today, not usable (2D). Includes logo images; this repo does not ship Atlus logos. |
| All-Out and Finishing Touch | 29 | png, jpg | 64 MB | 9 | used today, not usable (2D) |
| Other Official Images | 23 | png, jpg | 26 MB | 5 | used today, not usable (2D) |
| Guest Illustrations (commissioned) | 21 | jpg, png | 16 MB | 0 | not usable (2D) |
| Promotional and Seasonal Art | 16 | png, jpg | 26 MB | 1 | used today, not usable (2D). Includes stylised Tokyo skyline stills used as the battle backdrop. |
| Key Art and Promo | 15 | png, jpg | 23 MB | 0 | not usable (2D) |
| Wallpapers | 12 | png, jpg | 15 MB | 1 | used today, not usable (2D) |
| Concept Art | 9 | jpg, png | 3 MB | 0 | not usable (2D) |
| Box and Cover Art | 7 | jpg, png | 3 MB | 0 | not usable (2D) |

There is no dedicated UI chrome, font, icon-atlas or menu-sprite category. Portraits, cut-ins, All-Out cards, wallpapers and key art are the UI-adjacent stills. Logos in Key Visuals and Promo stay out of the game.

Nothing here is an environment mesh. The closest 2D stand-ins are wallpapers, skyline promo stills, and a handful of map or dungeon illustrations filed under key art (still rasters).

## Model categories (zip only)

| Category | Count | Formats | Rough size | Platforms | Referenced today | Tags |
| --- | --- | --- | --- | --- | --- | --- |
| Playable Characters | 23 | zip | 119 MB, about 0.4–16 MB each | PS3, PS4, PC | 0 | usable for 3D |
| Outfits | 21 | zip | 22 MB, about 0.8–1.5 MB each | Vita | 0 | usable for 3D (costume zips for one protagonist, Dancing in Starlight) |
| Personas / Shadows | 8 | zip | 13 MB, about 0.7–2.8 MB | PS3, PS4 | 4 | used today (as a still source), usable for 3D |
| Non-Playable Characters | 7 | zip | 22 MB, about 0.7–6.7 MB | PS3, PS4 | 0 | usable for 3D |
| Important NPCs / Palace Rulers | 3 | zip | 49 MB, about 5.6–36.7 MB | PC | 0 | usable for 3D, with a size problem (below) |
| Unused Content | 2 | zip | under 1 MB | PS4 | 0 | not usable (marked unused or early) |
| Cutscene / Lobby Characters | 2 | zip | 13 MB, about 5.3–7.9 MB | Switch | 0 | usable for 3D (Tactica lobby/cutscene meshes; rig unknown) |
| Locations | 1 | zip | 7.2 MB | PS4 | 0 | usable for 3D (one place: Cafe Leblanc) |
| Shadows (Overworld) | 1 | zip | 0.4 MB | PS4 | 0 | usable for 3D (a single overworld shadow, not a roster Persona) |
| Personas / Shadow | 1 | zip | 4.6 MB | PC | 1 | used today (as a still source), usable for 3D |
| Shadows / Personas | 1 | zip | 4.1 MB | PS4 | 1 | used today (as a still source), usable for 3D |
| Playable Characters (DLC) | 1 | zip | 2.5 MB | PC | 0 | usable for 3D |

Persona and shadow zips referenced today, by `character`: Slime, Jack Frost (PS4 and a separate PC zip), Mothman, Black Frost, Quetzalcoatl, Satan. The same pipeline also finds Arsene, Loki and Necronomicon zips that are not in the current model-slot list because those Personas already have 2D stills. Zorro has no model entry.

Workers static assets reject a single file over 25 MB. One zip is over that cap: Important NPCs / Palace Rulers, character “Suguru Kamoshida (Misc)”, PC, about 36.7 MB. `scripts/p5-selection.mjs` skips anything over 25 MB. Whether the unzipped mesh is under the cap is not in the manifest.

Category labels for Persona/shadow models are not normalised. Three strings exist: `Personas / Shadows`, `Personas / Shadow`, and `Shadows / Personas`. Selection ignores the label and matches `character`.

## Audio

No entry has an audio extension, an audio category, or a music/SFX path. `usable for audio`: none. The two `extraFiles` are a CSV and a text file under `assets/art/`, not sound.

Playback policy (24 Dec 2026): audio comes **only** from this package. There is no in-repo synth fallback and no third-party bank. Cues with no package file are silence. See `docs/audio.md`.

## What this means for later tickets

- **3D characters (#87).** Playable, outfit, NPC, DLC and Persona/shadow zips are the candidates. Coverage is a sample, not the compendium: many roster Personas have a still and no zip. Inner format, skeleton and animation clips are not in the manifest, so a glTF/Draco/KTX2 plan cannot be chosen from this catalogue alone.
- **3D environments.** One location zip (Cafe Leblanc). No palace, Mementos, or battle-arena mesh. Arenas have to be original geometry, or 2D backdrops (the skyline still already used as `ui.battleBg`).
- **Audio (#74).** The package cannot supply an audio bank at 2.0.0. The pipeline already has an audio category (`AUDIO_SELECTION` → `P5_AUDIO_INDEX`). A bank exists only if a later package version adds audio under the same licence. Until then every cue is silent — never a substituted or synthesised file.

## Open questions

These block #87 (package models) and #74 (audio). They need a decision or a package change from Humza. This inventory does not guess zip internals by downloading them.

1. **What is inside a model zip?** The manifest only records `.zip`, platform, character and size. #87 needs the mesh format (glTF, FBX, PMX, game-native, or something else), whether a skeleton and clips exist, and whether textures are packed beside the mesh. That requires a licensed look at one zip per platform (PS3, PS4, Vita, PC, Switch), with the extracted files kept out of git.
2. **Which zips are actually rigged for battle?** Playable-character, outfit, cutscene and Persona zips may be static exports. Idle, attack, hit, down and victory clips are not listed. If clips are missing, #87 stays on billboards plus a static mesh.
3. **Is Cafe Leblanc the only environment we will ever get?** One location zip cannot fill palaces or Mementos. Confirm whether more location zips will be added to the package, or whether arenas stay original geometry plus 2D backdrops.
4. **How should the 36.7 MB Kamoshida zip be treated?** It cannot be deployed as one Workers static file. Either exclude it, or extract and compress under the cap at build time. The unzipped size is unknown.
5. **Will Persona/shadow category names be normalised?** Three labels describe the same kind of model. Selection survives that, but a 3D loader that filters on `category` will miss entries until the labels match or the loader matches `character` instead.
6. **Does the package gain an audio category?** #74 cannot ship a package audio bank from 2.0.0. Either audio stays synthesised only, or the private package grows a licensed audio set (format, loop points, loudness) before the pipeline in #34 learns an audio category. Official game rips that are not already in the package stay out of scope.
