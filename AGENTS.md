# AGENTS.md — One More!

Unofficial Persona 5-style battle simulator (fan project, not affiliated with Atlus). Live: https://one-more.humza.website

- Stack: React 19 + TS + Vite, custom CSS, no Tailwind, 430px portrait PWA.
- Engine: `src/game/engine.ts` is seeded-RNG deterministic for combat (`state + action → new state + events`); UI animates its events. Keep rules there, not in components. Battle ids include a timestamp, so identical seeds are not bit-identical full states.
- Data: `src/game/data.ts` — real names/skills/affinity facts, original descriptions only. Never copy wiki/Atlus text.
- Official art is not committed. `@hum2a/persona5-assets` + `scripts/p5-assets.mjs` pull a curated set into gitignored `public/p5/` when `P5_ASSETS_KEY` is set (env or `.env.local`); missing key → exit 0 + SVG fallbacks; rejected key → exit 1. Never print the key. Never commit `public/p5/`, asset zips, or models. Never draw/trace Atlus characters. Sprites: `src/components/Sprites.tsx` + `src/lib/p5Art.ts`. No Atlus logos/fonts/music/SFX — audio is synthesized in `src/lib/audio.ts`. Themes in `src/lib/theme.ts`; engine owns wallet/shop, negotiation, Wild Card, guns, instant-kill, barriers, ailments, passives, accuracy, escape, affinities; `src/lib/shareCard.ts` renders result cards.
- Verify: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`, preview smoke.
- Deploy: dispatch-only Cloudflare Worker `one-more` at one-more.humza.website (`BASE_PATH=/`, secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `P5_ASSETS_KEY`).
- Related: p5.humza.website, playground.humza.website, humza.website. Fan project only — Atlus IP is not granted; no software licence file in-repo.
