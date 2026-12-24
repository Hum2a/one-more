# ADR 0002 — No Cloudflare preview deploys; flags are local

## Status

Accepted.

## Context

Issue #36 asked for a staging Worker, PR preview deployments, and a typed flag registry (`renderer3d`, `multiplayer`, `cloudSync`). The live Worker is a single free-tier production service (`one-more` at one-more.humza.website). Owner policy: **no Cloudflare preview URLs**, production-only Worker, Deploy remains dispatch-only. Fork pull requests must never receive secrets.

## Decision

- Do **not** add `one-more-staging`, Workers preview URLs, or a second deploy workflow.
- Production Deploy stays dispatch / `repository_dispatch` on `.github/workflows/deploy-cloudflare.yml`. CI never reads secrets.
- Staging is local: `npm run preview` against a keyless or keyed build. Promotion is “merge to `main`, then dispatch Deploy”.
- Feature flags are a typed runtime registry in `src/lib/flags.ts`. Defaults are all off. Overrides: `VITE_FLAG_*` at build time, then `localStorage['one-more:flags']`, then `?flag.<id>=` / `?flags=` in the URL. URL and localStorage toggles do not need a rebuild. There is no remote JSON from the Worker.

## Consequences

- Large features can still ship dark (`renderer3d`, `multiplayer`, `cloudSync` stay false until an override).
- Fork PRs keep the keyless empty-frame CI path.
- See `docs/feature-flags.md`.
