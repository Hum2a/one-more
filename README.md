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

Character sprites, portraits, All-Out cards, Persona stills and menu backgrounds are licensed Persona 5 artwork. They are **never committed**. Deployed builds pull them from [`@hum2a/persona5-assets`](https://www.npmjs.com/package/@hum2a/persona5-assets) at build time into a gitignored `public/p5/` folder. Without the licence key the UI shows a neutral empty frame — it does not draw a character. Atlus logos, fonts, music and SFX are not used — every sound is synthesized live with Web Audio.

## Features

- **Quick Battle** — a random team of three shadows
- **Wave Mode** — escalating teams; party HP/SP carry over with a partial restore between waves
- **Boss fights** — Satan (weakness rotates every round) or Satanael (summons, charges, enrages)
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
- **Licensed art** — WebP sprites, portraits, All-Out cards, Persona stills, and title, menu, victory and battle backgrounds, pulled when `P5_ASSETS_KEY` is present

### Battle rules (short)

Turn order by agility. Elements: Physical, Gun, Fire, Ice, Electric, Wind, Psychic, Nuclear, Bless, Curse, Almighty. Affinities: weak / resist / null / drain / repel (Almighty ignores affinities and barriers). Weakness hits and criticals knock down and grant **One More**; down every shadow for a **Hold Up**. Guard halves damage, blocks knockdown, and restores a little SP. Buffs/debuffs last three turns. Charge / Concentrate multiply the next physical / magic hit by 2.5×. Multi-hit skills strike repeatedly.

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19 + TypeScript, custom CSS (no Tailwind), 430px portrait PWA |
| Build | Vite 8, Sharp WebP pipeline |
| Engine | Seeded `src/engine/` combat module — `state + action → new state + events`. Plain JSON state, no clock, no React or DOM imports. |
| Data | `src/game/data.ts` — real names/skills/affinities, original flavour text only |
| Art | `@hum2a/persona5-assets` pull (`scripts/p5-assets.mjs`); empty frames when the key is absent |
| Audio | Synthesized Web Audio in `src/lib/audio.ts` (music off by default, mute toggle) |
| Host | Cloudflare Worker `one-more` serving `dist/` (SPA fallback for pages, 404 for missing `/assets/*`) |

## Setup

Node 22+ recommended (matches the Deploy workflow).

```bash
git clone https://github.com/Hum2a/one-more.git
cd one-more
npm ci
npm run dev
```

Open the URL Vite prints.

### Licensed art

Set `P5_ASSETS_KEY` in the environment or in a gitignored `.env.local`:

```bash
# .env.local — never commit this file
P5_ASSETS_KEY=your-licence-key
```

`npm run dev` and `npm run build` run the pull first (`predev` allows a missing key; `prebuild` does too, unless `CI` or `P5_ASSETS_REQUIRED` is set):

| Key state | Behaviour |
| --- | --- |
| Missing, `npm run dev` (including when `CI` is set) | Exit 0, because `predev` passes `--allow-missing`. Empty frames (no drawn characters) |
| Missing, a non-CI `npm run build` | Exit 0, null art index → empty frames |
| Missing, CI `npm run build` or `P5_ASSETS_REQUIRED=1` without `--allow-missing` | Exit 1 with a short explanation. The Deploy workflow always sets this. |
| Present & valid | Download curated stills and any roster model zips → WebP under `public/p5/` → regenerate `src/game/p5AssetIndex.generated.ts` |
| Present & rejected, or a selected file missing | Exit 1 (fail the build) |

`npm run deploy` rebuilds first, then refuses to upload unless every index slot is filled and the matching file is in `dist/`. Pulled files are gitignored. The service worker precaches only the app shell; `/p5/` loads when an image asks for it and is kept in a separate runtime cache. Team portraits and the battle backdrop use lazy loading. Never commit asset images, models or zips; never print the key.

The Shadow roster and Joker’s recruitable stock only include Personas that have a 2D still or a model zip in `@hum2a/persona5-assets`. Model zips are extracted in a gitignored cache and a real image already inside (preview or albedo, never a drawn copy) is converted to WebP. Mona’s Persona is Mercurius (concept still) because Zorro has neither a still nor a zip. Alice Hiiragi and the Joker/Pixie showtime are different pictures and are not used as stand-ins. Raw zips stay out of `public/` so they are not uploaded.

## Scripts

| Script | Purpose |
| --- | --- |
| `npm run assets` | Pull + WebP optimise + regenerate art index (empty-frame index without a key, unless CI requires it) |
| `npm run dev` | `predev` assets, then Vite |
| `npm run build` | `prebuild` assets, then `tsc -b` + Vite production build |
| `npm run preview` | Serve the production build locally |
| `npm run perf` | Headless seeded battle; writes gitignored `perf-report.json` (see `docs/performance.md`) |
| `npm run test` | Vitest — engine + art helpers (seeded RNG) |
| `npm run test:watch` | Vitest watch mode |
| `npm run typecheck` | `tsc -b` |
| `npm run lint` | oxlint |
| `npm run deploy` | Rebuild, confirm `dist/` contains every indexed art file, then `wrangler deploy -c wrangler.worker.toml` |

Verify before shipping: `npm run check:assets`, `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`, then `npm run preview`.

## CI

Pull requests and pushes to `main` run [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (workflow name **CI**, job name **`ci`**). Mark `ci` as the required check. It installs with `npm ci`, then runs `npm run check:assets`, `npm run typecheck`, `npm run lint`, `npm run test`, and a keyless build: `node scripts/p5-assets.mjs --allow-missing`, then `tsc -b` and `vite build`. Actions sets `CI`, so a plain `npm run build` would stop without a licence key; the keyless flag keeps fork PRs on the empty-frame path. The workflow reads no secrets. A failing guard, typecheck, lint, test or build fails the job. The job summary lists `dist/` sizes and does not enforce a budget. After the build it confirms the dev perf overlay is absent from `dist`, runs `npm run perf`, and uploads `perf-report.json`. A missed budget or a failed browser run does not fail `ci`. This workflow does not deploy and does not turn on Cloudflare preview URLs. Production publish stays on the dispatch-only Deploy workflow.

## Deploy

Live only at **[https://one-more.humza.website](https://one-more.humza.website)**. `BASE_PATH` in `vite.config.ts` defaults to `/`. `workers.dev` and preview URLs are off. The workflow never prints secret values; `wrangler.worker.toml` has no account id.

**Cloudflare** — [`.github/workflows/deploy-cloudflare.yml`](./.github/workflows/deploy-cloudflare.yml) (Actions name **Deploy**) is **dispatch-only**. A push does not publish. Actions → **Deploy** → **Run workflow**. It tests, requires `secrets.P5_ASSETS_KEY`, pulls art, builds with `BASE_PATH=/`, checks that every art slot was filled, and deploys Worker `one-more`. A missing key fails the job before anything is published.

Repository secrets:

| Secret | Used for |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Wrangler deploy |
| `CLOUDFLARE_ACCOUNT_ID` | Wrangler deploy |
| `P5_ASSETS_KEY` | Build-time `@hum2a/persona5-assets` pull. Required for Deploy. Optional for local dev and unit tests. |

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

Unofficial fan project, **not affiliated with Atlus**. Character, Persona, shadow and skill names and game facts belong to their owners. Writing and audio in this repository are original. Official Persona 5 artwork is **not stored here** — it is pulled only with a private licence key via `@hum2a/persona5-assets` and must not be redistributed from forks or CI caches. Atlus logos, fonts, music and sound effects are not used.
