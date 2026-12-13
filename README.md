<p align="center">
  <img src="public/icons/icon.svg" alt="One More!" width="96" height="96" />
</p>

# One More!

[![Live](https://img.shields.io/badge/live-one--more.humza.website-e60012?style=flat-square)](https://one-more.humza.website)
[![Deploy](https://github.com/Hum2a/one-more/actions/workflows/deploy-cloudflare.yml/badge.svg)](https://github.com/Hum2a/one-more/actions/workflows/deploy-cloudflare.yml)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)](https://vite.dev)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com)

**Hit a weakness. Take One More. Pass the baton. Finish with an All-Out Attack.**

Phone-first turn-based battle simulator in the spirit of Persona 5 — a portrait PWA you can install, with a seeded combat engine underneath and theatrical UI on top.

**Play now → [one-more.humza.website](https://one-more.humza.website)**

---

## What it is

Unofficial fan project, **not affiliated with Atlus**. Character, Persona, shadow and skill names and game facts belong to their owners. Presentation, writing and audio in this repo are original.

Battle silhouettes ship as original SVG sprites in `src/components/Sprites.tsx`. Official Persona 5 artwork is **never committed**. Deployed builds (and local machines with `P5_ASSETS_KEY`) pull Humza’s privately licensed set from [`@hum2a/persona5-assets`](https://www.npmjs.com/package/@hum2a/persona5-assets) at build/dev time into a gitignored `public/p5/` folder. Forks, CI and agents without the key keep the SVG sprites automatically. Atlus logos, fonts, music and SFX are not used — every sound is synthesized live with Web Audio.

## Features

- **Quick Battle** — a random team of three shadows
- **Wave Mode** — escalating teams; party HP/SP carry over with a partial restore between waves
- **Boss fights** — The Reaper (weakness rotates every round) or Alice (summons, charges, enrages)
- **Party of four** from eight Phantom Thieves (Joker, Skull, Panther, Mona, Fox, Queen, Noir, Crow), each with their initial Persona, real skills and affinities
- **Difficulty** Easy / Normal / Hard — scales shadow stats and how eagerly the AI hunts weaknesses
- **Arena UI** — team preview, inspect panels, affinity discovery (`???` → revealed), persistent battle log, idle motion, attack lunges, Persona apparitions, element FX and damage popups
- **One More / Baton Pass / Hold Up / All-Out Attack** — knockdown chains, pass ranks, and finishers
- **Negotiation** — demand yen, demand an item, or recruit a shadow as a Persona card for Joker; personalities and wounds change the odds
- **Joker Wild Card** — switch Personas once per turn (stock grows from recruits); other Thieves keep a fixed Persona
- **Guns & ammo**, **Down Shot**, **instant kill** (Hama/Mudo), **barriers**, **ailments** + Technicals, **passives**, accuracy/evasion, and chance-based escape (blocked on bosses)
- **Yen wallet + item shop** persisted on-device (Medicine, Snuff Soul, Revival Bead, Amrita Soda, Life Ointment, Soul Food)
- **Themes** — Persona 5 (default), Persona 3 moonlight, Persona 4 TV yellow — menus, banners, sound voicings and battle groove follow your pick
- **Share card** — on-device PNG result card via Web Share (download fallback)
- **Licensed art pull** — optional curated WebP set (portraits, All-Out cards, Persona apparitions, title/menu/victory art) when `P5_ASSETS_KEY` is present

### Battle rules (short)

Turn order by agility. Elements: Physical, Gun, Fire, Ice, Electric, Wind, Psychic, Nuclear, Bless, Curse, Almighty. Affinities: weak / resist / null / drain / repel (Almighty ignores affinities and barriers). Weakness hits and criticals knock down and grant **One More**; down every shadow for a **Hold Up**. Guard halves damage, blocks knockdown, and restores a little SP. Buffs/debuffs last three turns. Charge / Concentrate multiply the next physical / magic hit by 2.5×. Multi-hit skills strike repeatedly.

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19 + TypeScript, custom CSS (no Tailwind), 430px portrait PWA |
| Build | Vite 8, optional Sharp WebP pipeline |
| Engine | Seeded `src/game/engine.ts` combat engine — `state + action → new state + events` |
| Data | `src/game/data.ts` — real names/skills/affinities, original flavour text only |
| Art | SVG fallbacks + optional `@hum2a/persona5-assets` pull (`scripts/p5-assets.mjs`) |
| Audio | Synthesized Web Audio in `src/lib/audio.ts` (music off by default, mute toggle) |
| Host | Cloudflare Worker `one-more` serving `dist/` as static assets (SPA fallback) |

## Setup

Node 22+ recommended (matches the Deploy workflow).

```bash
git clone https://github.com/Hum2a/one-more.git
cd one-more
npm ci
npm run dev
```

Open the URL Vite prints.

### Licensed art (optional)

Set `P5_ASSETS_KEY` in the environment or in a gitignored `.env.local`:

```bash
# .env.local — never commit this file
P5_ASSETS_KEY=your-licence-key
```

Then `npm run assets` (also runs automatically as `predev` / `prebuild`):

| Key state | Behaviour |
| --- | --- |
| Missing | Exit 0, null art index → original SVG sprites |
| Present & valid | Download curated set → WebP under `public/p5/` → regenerate `src/game/p5AssetIndex.generated.ts` |
| Present & rejected | Exit 1 (fail the build) |

Pulled files are gitignored. The service worker does **not** precache `/p5/` (keeps the PWA cache small). Never commit asset images, models or zips; never print the key.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run assets` | Pull + WebP optimise + regenerate art index (SVG-fallback index without a key) |
| `npm run dev` | `predev` assets, then Vite |
| `npm run build` | `prebuild` assets, then `tsc -b` + Vite production build |
| `npm run preview` | Serve the production build locally |
| `npm run test` | Vitest — engine + art helpers (seeded RNG) |
| `npm run test:watch` | Vitest watch mode |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | oxlint |
| `npm run deploy` | `wrangler deploy -c wrangler.worker.toml` (uploads current `dist/`) |

Verify before shipping: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`, then `npm run preview`.

## Deploy

Live only at **[https://one-more.humza.website](https://one-more.humza.website)**. `BASE_PATH` in `vite.config.ts` defaults to `/`. `workers.dev` and preview URLs are off. The workflow never prints secret values; `wrangler.worker.toml` has no account id.

**Cloudflare** — [`.github/workflows/deploy-cloudflare.yml`](./.github/workflows/deploy-cloudflare.yml) (Actions name **Deploy**) is **dispatch-only**. A push does not publish. Actions → **Deploy** → **Run workflow**. It tests, pulls art with `secrets.P5_ASSETS_KEY` when set, builds with `BASE_PATH=/`, and deploys Worker `one-more`.

Repository secrets:

| Secret | Used for |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Wrangler deploy |
| `CLOUDFLARE_ACCOUNT_ID` | Wrangler deploy |
| `P5_ASSETS_KEY` | Build-time `@hum2a/persona5-assets` pull (optional locally; set in Actions for licensed production art) |

From a logged-in machine:

```bash
BASE_PATH=/ npm run build
npm run deploy
```

## Related projects

| Project | URL |
| --- | --- |
| **One More!** (this game) | [one-more.humza.website](https://one-more.humza.website) |
| Persona 5 asset / reference site | [p5.humza.website](https://p5.humza.website) |
| Specimen Archive (motion playground) | [playground.humza.website](https://playground.humza.website) |
| Humza’s site | [humza.website](https://humza.website) |

## Licence

Unofficial fan project, **not affiliated with Atlus**. Character, Persona, shadow and skill names and game facts belong to their owners. Presentation, writing and audio in this repository are original; battle silhouettes ship as original SVG sprites. Official Persona 5 artwork is **not stored here** — it is pulled only with a private licence key via `@hum2a/persona5-assets` and must not be redistributed from forks or CI caches. Atlus logos, fonts, music and sound effects are not used.
