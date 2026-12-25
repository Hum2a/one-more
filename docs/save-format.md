# Save format

One More stores a single versioned document. Licensed art, audio, and models are never written into it.

## Where it lives

| Key | Store | Role |
| --- | --- | --- |
| `one-more:save` | IndexedDB database `one-more`, object store `kv` | Current document |
| `one-more:save-backup` | same store | Last document that passed checksum validation |
| `one-more:wallet`, `one-more:theme`, `one-more:muted` | `localStorage` | Legacy keys, read once and then removed |

`openSaveAdapter` opens IndexedDB. If `indexedDB` is missing or the open/read fails, the same two keys are stored in `localStorage` instead. The app calls `loadGame`, which does not throw: a bad primary is replaced by the backup, then by a legacy import, then by a fresh document. The home screen shows the recovery notice when the backup or a reset was used.

## Document (schemaVersion 5)

`exportSave` writes canonical JSON: object keys sorted at every level, no extra whitespace. `checksum` is the FNV-1a 32-bit hash (8 lowercase hex digits) of that canonical form **with the `checksum` field removed**.

```json
{
  "autosave": null,
  "checksum": "aaaaaaaa",
  "progress": {
    "bossId": "satan",
    "difficulty": "normal",
    "mode": "quick",
    "team": ["joker", "skull", "panther", "mona"],
    "wallet": { "items": { "medicine": 3 }, "loadouts": {}, "yen": 2500 },
    "wave": 1,
    "personaXp": {},
    "thiefXp": {},
    "compendium": []
  },
  "bestiary": {},
  "schemaVersion": 5,
  "settings": {
    "audio": {
      "master": { "muted": false, "volume": 1 },
      "music": { "muted": false, "volume": 1 },
      "sfx": { "muted": false, "volume": 1 },
      "ui": { "muted": false, "volume": 1 },
      "voice": { "muted": false, "volume": 1 }
    },
    "confirmActions": true,
    "effectsOn": true,
    "language": "en",
    "musicOn": false,
    "muted": false,
    "quality": "auto",
    "recommendWeak": true,
    "rememberLastAction": true,
    "telemetryOptIn": false,
    "textSize": "normal",
    "theme": "persona-5",
    "tipsSeen": [],
    "tutorialDone": false
  },
  "slots": [null, null, null]
}
```

- `settings` — theme (`persona-5`, `persona-3`, `persona-4`), muted sound, music toggle, `telemetryOptIn` (local diagnostics, default false; see `docs/telemetry.md`), `audio` bus levels, and gameplay/display prefs (`confirmActions`, `rememberLastAction`, `recommendWeak`, `textSize`, `effectsOn`, `quality`, `language`, `tutorialDone`, `tipsSeen`). Each bus is `master`, `music`, `sfx`, `voice`, or `ui`, with `volume` from 0 to 1 and `muted`. Volume `1` is unity. The Sound button still uses `muted`. Schema 1 saves gain the default levels (volume 1, unmuted) on load. Schema 2 saves gain `telemetryOptIn: false`. Schema 3 saves gain default prefs.
- `bestiary` — discovered affinities per shadow species id. Unknown stays omitted (`???` in the UI). First discovery wins on merge.
- `progress` — live wallet (yen, item stacks, equipment loadouts per thief), party of four known thief ids, mode, difficulty, boss id, wave number, Persona/thief XP, and the Persona compendium. Battle state is not stored. A refresh resumes the menu with this wallet and wave, not a mid-turn fight. Schema 4 saves gain empty `loadouts`, `personaXp`, `thiefXp` and `compendium` on load.
- `slots` — three manual snapshots. Each slot is `{ "savedAt": <epoch ms>, "progress": { ... } }` or `null`.
- `autosave` — the same shape, written between waves and after a shop purchase.

Unknown item ids are dropped. Missing items are filled from the current stock defaults. Yen is clamped to a non-negative integer.

## Writing

`writeSave` checksums the new document. If the current primary still validates and differs, it is copied to `one-more:save-backup` first. A corrupt primary does not overwrite a good backup.

The menu can save, load, or delete a slot, download the canonical document as `one-more-save.json`, or import that file. Import parses JSON, runs migrations, checks the checksum, and replaces the primary (the previous good primary becomes the backup). A bad file leaves the current save in place and shows an error.

## Migrations

`parseDocument` reads `schemaVersion` and walks `MIGRATIONS` in `src/lib/save.ts`. Each entry is `fromVersion → (loose) => nextLoose` and must set `schemaVersion` to `fromVersion + 1`. The checksum of the declared version is verified once before migrations run, so a tampered older save is not rewritten into a valid new one. After the chain reaches `SAVE_SCHEMA_VERSION`, the document is sealed. A migrated document is sealed with a new checksum. A newer version than this build is rejected. A gap in the chain is rejected.

Schema 1 is the first document. `MIGRATIONS[1]` adds default `settings.audio`. `MIGRATIONS[2]` adds `settings.telemetryOptIn` (false). `MIGRATIONS[3]` adds gameplay prefs and an empty `bestiary`. `MIGRATIONS[4]` adds equipment loadouts on the wallet plus `personaXp`, `thiefXp` and `compendium`.

To add schema 6:

1. Bump `SAVE_SCHEMA_VERSION` to `6`.
2. Add `MIGRATIONS[5]` that returns a schema 6 object.
3. Extend `documentBody` so the final normaliser understands schema 6, and add checksum rules for schema 5 in `verifyChecksum` (the previous current body).
4. Add a fixture of a real schema 5 export and assert it migrates in `src/lib/save.test.ts`.
5. Update this file.

Legacy keys are not a document version. `fromLegacy` builds schema 1 from a wallet JSON string (the old `JSON.stringify` of `{ yen, items }`), a theme id, and a muted flag of `"1"` or `"0"`. `loadGame` does this only when neither the primary nor the backup validates, then deletes the legacy keys.
