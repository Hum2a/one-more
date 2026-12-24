# Audio sourcing policy

Decision (24 Dec 2026): **playback audio comes only from `@hum2a/persona5-assets`.** If a cue has no file in that package, it is silence. Do not bundle third-party audio libraries. Do not synthesise placeholder music or SFX.

## Allowed

- Files pulled at build time from `@hum2a/persona5-assets` into gitignored `public/p5/audio/`, gated by `P5_ASSETS_KEY`.
- Mixing, pitch/gain variation, ducking, and crossfades of those buffers in `src/lib/mixer.ts`.
- Original UI copy describing mute / music / juice controls.

## Prohibited

- Official game music or SFX that are not already in the private package.
- Third-party SFX/music packs committed or fetched at runtime.
- Synthesised placeholder hits, stingers, or grooves used as stand-ins for missing package files.
- Committing `.mp3`, `.wav`, `.ogg`, or any other audio extension (`npm run check:assets` fails).

## Pipeline

`scripts/p5-selection.mjs` defines `AUDIO_SELECTION` (SFX slots `sfx.*` and music slots `music.{state}` plus optional `.rhythm` / `.bass` / `.lead` layers). `scripts/p5-assets.mjs` copies a matching package file when `list({ type: 'audio' })` or an audio extension in the manifest hits an alias. Package **2.0.0** has no audio type, so the generated `P5_AUDIO_INDEX` is all `null` and the game stays silent.

Optional audio slots are not required to deploy. If an index path is non-null, `require-shipped-art` checks that the file exists in `dist/`.

Runtime: `src/lib/audio.ts` fetches filled index URLs, `decodeAudioData`, and `loadBank`. `play` / `playSfx` / `playEventCues` no-op when the cue is missing. Music (`src/lib/music.ts`) is **off by default** (`musicOn: false`) and only starts package loops on the music bus.

## Manifest resolution

For each slot, the pull script tries `find(assetId)` then scans audio entries whose id, filename or path contains the slot or an alias (`hit`, `weak`, `music-battle`, …). No match → `null`. No substitute file is invented.

## Open questions for the owner

1. When will `@hum2a/persona5-assets` grow an `audio` type (formats, loop points, loudness)?
2. Should music layers be stems or full mixes per state?
3. Are theme voicings (P3/P4) separate package files, or is a small playback-rate shift on the P5 bank enough?
