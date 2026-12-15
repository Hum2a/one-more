# Save format

One More stores a single versioned document. Licensed art, audio, and models are never written into it.

## Where it lives

| Key | Store | Role |
| --- | --- | --- |
| `one-more:save` | IndexedDB database `one-more`, object store `kv` | Current document |
| `one-more:save-backup` | same store | Last document that passed checksum validation |
| `one-more:wallet`, `one-more:theme`, `one-more:muted` | `localStorage` | Legacy keys, read once and then removed |

`openSaveAdapter` opens IndexedDB. If `indexedDB` is missing or the open/read fails, the same two keys are stored in `localStorage` instead. The app calls `loadGame`, which does not throw: a bad primary is replaced by the backup, then by a legacy import, then by a fresh document. The home screen shows the recovery notice when the backup or a reset was used.

## Document (schemaVersion 1)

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
    "wallet": { "items": { "medicine": 3 }, "yen": 2500 },
    "wave": 1
  },
  "schemaVersion": 1,
  "settings": { "musicOn": false, "muted": false, "theme": "persona-5" },
  "slots": [null, null, null]
}
```

- `settings` — theme (`persona-5`, `persona-3`, `persona-4`), muted sound, music toggle.
- `progress` — live wallet, party of four known thief ids, mode, difficulty, boss id, and wave number. Battle state is not stored. A refresh resumes the menu with this wallet and wave, not a mid-turn fight.
- `slots` — three manual snapshots. Each slot is `{ "savedAt": <epoch ms>, "progress": { ... } }` or `null`.
- `autosave` — the same shape, written between waves and after a shop purchase.

Unknown item ids are dropped. Missing items are filled from the current stock defaults. Yen is clamped to a non-negative integer.

## Writing

`writeSave` checksums the new document. If the current primary still validates and differs, it is copied to `one-more:save-backup` first. A corrupt primary does not overwrite a good backup.

The menu can save, load, or delete a slot, download the canonical document as `one-more-save.json`, or import that file. Import parses JSON, runs migrations, checks the checksum, and replaces the primary (the previous good primary becomes the backup). A bad file leaves the current save in place and shows an error.

## Migrations

`parseDocument` reads `schemaVersion` and walks `MIGRATIONS` in `src/lib/save.ts`. Each entry is `fromVersion → (loose) => nextLoose` and must set `schemaVersion` to `fromVersion + 1`. The checksum is verified only after the chain reaches `SAVE_SCHEMA_VERSION`. A newer version than this build is rejected. A gap in the chain is rejected.

To add schema 2:

1. Bump `SAVE_SCHEMA_VERSION` to `2`.
2. Add `MIGRATIONS[1]` that returns a schema 2 object without a trusted checksum.
3. Extend `documentBody` so the final normaliser understands schema 2.
4. Add a fixture of a real schema 1 export and assert it migrates in `src/lib/save.test.ts`.
5. Update this file.

Legacy keys are not a document version. `fromLegacy` builds schema 1 from a wallet JSON string (the old `JSON.stringify` of `{ yen, items }`), a theme id, and a muted flag of `"1"` or `"0"`. `loadGame` does this only when neither the primary nor the backup validates, then deletes the legacy keys.
