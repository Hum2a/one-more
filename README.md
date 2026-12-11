# One More!

An unofficial Persona 5-style turn-based battle simulator — phone-first PWA, built with React 19 + TypeScript + Vite and custom CSS (no Tailwind).

**Unofficial fan project, not affiliated with Atlus.** Character, Persona, shadow and skill names and game facts belong to their owners; all presentation, writing, silhouettes and audio here are original. No Atlus art, logos, fonts, music or sound effects are used — every sound is synthesized live with WebAudio.

## Play

- **Quick Battle** — a random team of three shadows.
- **Wave Mode** — escalating shadow teams; party HP/SP carry over with a partial restore between waves.
- **Boss: The Reaper** — one beefy shadow whose weakness rotates every round.
- Pick any four of the eight Phantom Thieves (Joker, Skull, Panther, Mona, Fox, Queen, Noir, Crow), each with their initial Persona, real skills and affinities.
- Difficulty (Easy / Normal / Hard) scales shadow stats and how eagerly the AI hunts your weaknesses.

## Battle rules

- Turn order by agility. Elements: Physical, Gun, Fire, Ice, Electric, Wind, Psychic, Nuclear, Bless, Curse, Almighty.
- Affinities: weak / resist / null / drain / repel.
- Weakness hits and criticals knock a target down and grant **One More**. During One More you can act again or **Baton Pass** to an ally who hasn't acted — each pass rank adds power and restores SP.
- Down every shadow for a **Hold Up**, then finish with an **All-Out Attack** (or let them up).
- **Guard** halves damage, blocks knockdown, and restores a little SP.
- Buffs/debuffs (attack, defence, agility) last three turns. Burn, shock, freeze and dizzy can afflict either side; matching follow-ups deal **Technical** damage and knock down.
- Items: Medicine, Snuff Soul, Revival Bead (limited stock per battle).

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

GitHub Pages via `.github/workflows/deploy.yml` on pushes to `main`. (A `humza.website` subdomain could replace this later.)
