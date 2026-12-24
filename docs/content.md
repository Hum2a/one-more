# Content pipeline

Game tables live in `content/*.json`. `src/game/schema.ts` validates them. `src/game/registry.ts` exports typed registries. `src/game/data.ts` re-exports those plus labels the engine already used.

`CONTENT_VERSION` (`roster-1`) is stamped on every battle. `CONTENT_HASH` is a stable FNV-1a of the canonical tables; it changes when content changes.

Original flavour text only — never copy wiki or Atlus copy. Art slots must already exist in `src/game/p5AssetIndex.generated.ts` (null empty frames are fine).

## Files

| File | Holds |
| --- | --- |
| `content/skills.json` | Skills |
| `content/party.json` | Phantom Thieves |
| `content/shadows.json` | Shadows and bosses |
| `content/personas.json` | Joker Wild Card stock |
| `content/items.json` | Shop items |
| `content/encounters.json` | Quick pool, wave tiers, boss ids |
| `content/arenas.json` | One arena per theme |

## Add a skill

1. Append an object to `content/skills.json` with a kebab-case `id`, `name`, `kind`, `power`, `spCost`, `accuracy`, `target`, and original `blurb`.
2. Optional fields: `element`, `hpCostPct`, `hits`, ailments, buffs, `passive`.
3. Point a unit or persona at that `id`.
4. Run `npm run test` — invalid rows fail as `skills.json:[n].field`.

## Add a shadow

1. Append to `content/shadows.json` with stats, affinities, skill ids, and original `role` / `blurb`-adjacent copy.
2. Add the id to `content/encounters.json` (`quickPool` and/or a `waveTiers` row). Bosses also need `"boss": true` and an entry in `bosses`.
3. The generated art index must already contain `shadow.<id>` (from `scripts/p5-selection.mjs`). Do not commit images.
4. If Joker can recruit it, add a matching row to `content/personas.json` whose `name` is in `PERSONA_NAME_TO_SLOT`.

## Add a persona (party thief or Joker stock)

1. Party: `content/party.json` — `id` must have `party.<id>.sprite`, `.portrait`, and `.allOut` slots; `persona` must map in `PERSONA_NAME_TO_SLOT`.
2. Joker stock: `content/personas.json` — `id` kebab-case, `name` mapped for art, skill and passive ids must exist.

Vite hot-reloads these JSON files during `npm run dev`.
