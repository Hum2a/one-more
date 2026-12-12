# One More!

An unofficial Persona 5-style turn-based battle simulator — phone-first PWA, built with React 19 + TypeScript + Vite and custom CSS (no Tailwind).

**Unofficial fan project, not affiliated with Atlus.** Character, Persona, shadow and skill names and game facts belong to their owners; all presentation, writing, silhouettes and audio here are original. No Atlus art, logos, fonts, music or sound effects are used — every sound is synthesized live with WebAudio.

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
npm run dev        # local dev server
npm run test       # battle-engine tests (seeded RNG)
npm run typecheck
npm run lint
npm run build
npm run preview
```

The battle engine (`src/game/engine.ts`) is pure TypeScript with a seeded RNG: `state + action → new state + events`. Roster and skill data live in `src/game/data.ts`; all flavour text is written for this project.

## Deploy

Two hosts, two builds. The URL prefix is `BASE_PATH` in `vite.config.ts`. `npm run build` with no `BASE_PATH` matches GitHub Pages (`/one-more/`). Neither workflow prints secret values, and `wrangler.worker.toml` has no account id.

**GitHub Pages** — `.github/workflows/deploy.yml` runs on every push to `main` and on workflow dispatch. It tests, builds with `BASE_PATH=/one-more/`, and publishes `dist/` to https://hum2a.github.io/one-more/.

**Cloudflare** — `.github/workflows/deploy-cloudflare.yml` (Actions name **Deploy**) is dispatch-only. A push does not run it. Actions → **Deploy** → **Run workflow**. It tests, builds with `BASE_PATH=/`, and deploys the Worker `one-more` (`wrangler deploy -c wrangler.worker.toml`). That Worker serves `dist/` as static assets, with SPA fallback, at https://one-more.humza.website (custom domain on the zone `humza.website`). `workers.dev` and preview URLs are off.

Repository secrets for the Worker deploy:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

From a machine, after `npx wrangler login` or with those variables in the shell (build for the site root first; `npm run deploy` uploads `dist/` as it is):

```bash
BASE_PATH=/ npm run build
npm run deploy
```
