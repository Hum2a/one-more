# ADR 0001 — Content schema validation without Zod

## Status

Accepted.

## Context

Issue #32 asked for schemas (Zod or equivalent) over skills, units, personas, items, encounter tables, arenas and bosses, plus a CI check that names file and field on invalid content.

The battle engine must stay free of React, the DOM, and extra runtime libraries. A Zod (or similar) dependency would either leak into the engine bundle via `src/game/` or force a split that still needs the same field-level errors.

## Decision

Validate `content/*.json` with a small typed checker in `src/game/schema.ts`. It throws `ContentError` with `file` and `field`. `src/game/registry.ts` loads the JSON modules, validates them once at import, and exports the same registries the engine already consumed from `data.ts`.

`CONTENT_VERSION` is the human roster epoch stamped on battles. Bump it when a replay should refuse old content (currently `sim-2`). `CONTENT_HASH` is an FNV-1a of the canonical validated tables and changes when any field changes.

## Consequences

- `npm run test` fails on invalid content with a readable `skills.json:[0].spCost` style message.
- Vite hot-reloads JSON under `content/` in `npm run dev`.
- Adding a skill, shadow or persona is a JSON edit plus the art-index check; see `docs/content.md`.
