# One More!

An unofficial Persona 5-style turn-based battle simulator — phone-first PWA, built with React 19 + TypeScript + Vite and custom CSS (no Tailwind).

**Unofficial fan project, not affiliated with Atlus.** Character, Persona, shadow and skill names and game facts belong to their owners. Presentation, writing and audio here are original; battle silhouettes ship as original SVG sprites. Official Persona 5 artwork is **not stored in this repository**. Deployed builds (and local machines with `P5_ASSETS_KEY`) pull Humza’s privately licensed asset set from `@hum2a/persona5-assets` at build/dev time into a gitignored `public/p5/` folder; forks and CI without the key keep the SVG sprites automatically. Logos, fonts, music and sound effects from Atlus are not used — every sound is synthesized live with WebAudio.

## Play

- **Quick Battle** — a random team of three shadows.
- **Wave Mode** — escalating shadow teams; party HP/SP carry over with a partial restore between waves.
- **Boss fights** — The Reaper (weakness rotates every round) or Alice (summons guests, charges a huge blast, enrages when hurt).
- Pick any four of the eight Phantom Thieves (Joker, Skull, Panther, Mona, Fox, Queen, Noir, Crow), each with their initial Persona, real skills and affinities.
- Difficulty (Easy / Normal / Hard) scales shadow stats and how eagerly the AI hunts your weaknesses.

## Battle rules

Battles play out on screen in an arena — party below, shadows above, every unit an original SVG sprite with idle motion, attack lunges, Persona apparitions, element effects and damage popups. Before each fight a **team preview** shows both sides; tap any unit, in preview or mid-battle, to inspect stats, skills, passives and affinities. Enemy affinities start hidden (`???`), reveal as you hit them, and can be fully revealed with the free **Analyze** action. The battle log is persistent and scrollable.

- Turn order by agility. Elements: Physical, Gun, Fire, Ice, Electric, Wind, Psychic, Nuclear, Bless, Curse, Almighty.
- Affinities: weak / resist / null / drain / repel. Almighty ignores affinities and barriers.
- **Joker is a Wild Card**: he carries a stock of Personas (Arsène, Pixie, Jack-o'-Lantern, Silky, Berith, Archangel to start; recruited shadows join the stock) and can switch once per turn before acting — stats, affinities, skills and passives change with the Persona. Other Thieves keep their fixed Persona. Simplification: Joker's HP/SP pools stay his own across switches.
- **Guns** use limited ammo per battle (reloaded between waves); **Down Shot** guarantees one knockdown, once per battle.
- **Instant kill** (Hama/Mudo lines) is Luck-based, boosted against weakness, blocked by null/drain, and can be repelled back. **Barriers** Tetrakarn/Makarakarn reflect one physical/gun or magic hit.
- **Ailments**: burn, shock, freeze, dizzy, sleep, confuse, fear, despair, rage and brainwash, with Technical follow-ups (burn→Wind/Nuke, shock/freeze→Physical/Gun, mental ailments→Psy). Sleep skips turns and invites crits; fear can make shadows flee; despair drains SP and kills if it runs its course; rage auto-attacks; brainwash turns a unit on anyone; confuse may throw yen or waste the turn.
- **Passives**: Counter/High Counter, Apt Pupil, Regenerate/Invigorate, Dodge/Angelic Grace evasion, Resist/Null passives, Arms/Spell Master cost halves.
- **Accuracy/evasion** uses skill accuracy, agility buffs/debuffs, stat difference, ailment modifiers and evasion passives.
- **Escape** is chance-based (agility and difficulty) and impossible against bosses.
- Weakness hits and criticals knock a target down and grant **One More**. During One More you can act again or **Baton Pass** to an ally who hasn't acted — each pass rank adds power and restores SP.
- Down every shadow for a **Hold Up**, then finish with an **All-Out Attack**, let them up, or **negotiate**: demand yen, demand an item, or recruit the shadow as a Persona card that teaches Joker a skill for the run. Shadow personalities (timid / gloomy / upbeat / irritable) and wounds change the odds; refusal gives the shadows free turns.
- **Guard** halves damage, blocks knockdown, and restores a little SP (a deliberate simulator choice — it keeps SP economies moving without items).
- Buffs/debuffs (attack, defence, agility) last three turns. Burn, shock, freeze and dizzy can afflict either side; matching follow-ups deal **Technical** damage and knock down.
- **Charge / Concentrate** multiply the next physical / magic attack by 2.5×. Multi-hit skills (Double Fangs, Swift Strike, Rampage, Triple Down and friends) strike repeatedly.
- Battles and negotiation earn **yen**, persisted on-device with your item stock. Spend it in the **item shop** (home screen and between waves) on Medicine, Snuff Soul, Revival Bead, Amrita Soda, Life Ointment and Soul Food.
- **Themes**: Persona 5 (default), Persona 3 deep-blue moonlight, and Persona 4 bright-yellow TV — menus, banners, sound voicings and the battle groove follow your pick.
- After a battle, **share a result card** PNG rendered on-device in your active theme (Web Share API with download fallback).

## Develop

```bash
npm install
npm run dev        # pulls licensed art when P5_ASSETS_KEY is set, then Vite
npm run assets     # optional: pull + WebP optimise + regenerate art index
npm run test       # battle-engine tests (seeded RNG)
npm run typecheck
npm run lint
npm run build
npm run preview
```

Set `P5_ASSETS_KEY` in the environment or in a gitignored `.env.local` to download the curated official art set before `dev` / `build`. Without the key the pull exits cleanly and the game uses the original SVG sprites. Pulled files live under `public/p5/` (gitignored) and are resized to WebP for the phone-first PWA; the service worker does not precache them.

The battle engine (`src/game/engine.ts`) is pure TypeScript with a seeded RNG: `state + action → new state + events`. Roster and skill data live in `src/game/data.ts`; all flavour text is written for this project.

## Deploy

The app is served only by the Cloudflare Worker at https://one-more.humza.website. The URL prefix is `BASE_PATH` in `vite.config.ts` and defaults to `/`. The workflow never prints secret values, and `wrangler.worker.toml` has no account id.

**Cloudflare** — `.github/workflows/deploy-cloudflare.yml` (Actions name **Deploy**) is dispatch-only. A push does not run it. Actions → **Deploy** → **Run workflow**. It tests, builds with `BASE_PATH=/`, and deploys the Worker `one-more` (`wrangler deploy -c wrangler.worker.toml`). That Worker serves `dist/` as static assets, with SPA fallback, at https://one-more.humza.website (custom domain on the zone `humza.website`). `workers.dev` and preview URLs are off.

Repository secrets for the Worker deploy:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `P5_ASSETS_KEY` — licence key for `@hum2a/persona5-assets` (build-time only; art is not committed)

From a machine, after `npx wrangler login` or with those variables in the shell (build for the site root first; `npm run deploy` uploads `dist/` as it is):

```bash
BASE_PATH=/ npm run build
npm run deploy
```
