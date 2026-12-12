# AGENTS.md — One More!

Unofficial Persona 5-style battle simulator (fan project, not affiliated with Atlus).

- Stack: React 19 + TS + Vite, custom CSS, no Tailwind, 430px portrait PWA.
- Engine: `src/game/engine.ts` is pure and seeded-RNG deterministic; UI animates its events. Keep rules there, not in components.
- Data: `src/game/data.ts` — real names/skills/affinity facts, original descriptions only. Never copy wiki/Atlus text.
- No Atlus art, logos, fonts, music or SFX. Sprites are original SVG figures in `src/components/Sprites.tsx` (masked Thieves, emblem shadows, Persona apparitions); audio is synthesized in `src/lib/audio.ts` (music defaults off, mute toggle, per-theme voicings/grooves). Themes live in `src/lib/theme.ts`; wallet/shop, negotiation, Wild Card switching, guns/ammo, instant-kill, barriers, ailments, passives, accuracy, escape and affinity discovery stay in the engine; result-card rendering is `src/lib/shareCard.ts`.
- Verify: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`, preview smoke.
- Deploy: GitHub Pages workflow on `main` (`BASE_PATH=/one-more/`). Dispatch-only Cloudflare Worker `one-more` at one-more.humza.website (`BASE_PATH=/`, secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`).
