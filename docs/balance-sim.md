# Balance simulation CLI

Runs thousands of seeded AI-vs-AI battles through the pure engine and reports outcomes. Use it to tune difficulty and new content with data instead of feel.

```
npm run sim -- --party joker,skull,panther,mona --enemies cendrillon,slime,diego --n 5000 --difficulty hard
npm run sim -- --help
```

Source: `scripts/sim/` (TypeScript, bundled by `scripts/sim.mjs` with esbuild at launch; worker threads load the same bundle). It imports only `src/engine` and `src/game/data.ts`, never UI.

## What it reports

Per encounter and sweep cell: win / loss / escape / timeout rate, average party turns and rounds, damage taken (party HP lost), SP used, weakness hit rate (landed party hits that were weak hits), All-Out frequency (per battle and share of battles with at least one), One Mores, yen, and per-skill pick rates (share of party actions). Output is a readable table on stdout (`--format json` for JSON), plus `--json file` and `--csv file`.

Encounters whose win rate is below `--min-win` (default 0.2) or above `--max-win` (default 0.95) are flagged `TOO HARD` / `TOO EASY`. `--fail-on-flag` turns a flag into exit code 3.

## Reproducibility and parallelism

- Battle `i` uses engine seed `battleSeed(--seed, i)` (a pure integer mix), so the same flags always produce the same report.
- Work is cut into 100-battle chunks and spread over worker threads. Chunks return integer sums that are merged commutatively, so the report is identical for any `--workers` value (including `0`, in-process). `scripts/sim/sim.test.ts` asserts this.
- Policies use their own seeded stream, never the engine RNG.

## Policies

`--policy greedy` (default) is an expert ceiling: it reads true enemy affinities, revives and heals, exploits weaknesses, passes the baton after a One More, All-Outs on Hold Up and never escapes. `--policy random` is a floor. `--policy ./my-policy.mjs` loads a module whose default (or `policy`) export is `{ name, choose(state, rand) => Action }`; it must not mutate `state`. Enemies always use the engine's own `performEnemyTurn`. Read win rates as "what skilled play achieves", then compare against `random` to see the spread.

## Tuning and sweeps

Overrides are applied after `createBattle`, on top of the difficulty scale (1 = unchanged): `--enemy-hp-scale`, `--enemy-stat-scale` (enemy St and Ma, i.e. damage dealt), `--party-hp-scale`, `--party-stat-scale`. Sweep any of them, or difficulty, with `--sweep key=v1,v2,...` (repeatable, cartesian product):

```
npm run sim -- --enemies satanael --difficulty hard --n 2000 \
  --sweep enemyStatScale=1,0.9,0.8,0.7 --sweep enemyHpScale=1,0.85 --csv sweep.csv
```

Constants inside the engine (the hard `1.18` scale, damage formulas) are not flags: edit them, rerun with the same `--seed`, and compare. The same battle seeds mean the two runs differ only because of your change.

## Smoke in CI

`npm run sim -- --smoke ...` is `--n 100 --workers 2`. CI runs it on four hard encounters. It fails only if a battle throws (exit 1), so an engine crash is caught; win rates are reported, not gated.

## Baseline (documented)

Windows 11, 16 logical CPUs, Node 26, 8 worker threads (the default cap), greedy policy:

| Run | Time |
| --- | --- |
| 5,000 battles, one encounter (`satan`, hard) | about 7 s (about 700 battles/s) |
| 25,000 battles (5 encounters x 5,000, hard) | about 32 s |
| 2,000 battles x 8 sweep cells (16,000) | about 18 s |

Expect roughly a 3-4x slowdown on a 2-core CI runner. Two identical 25,000-battle runs wrote byte-identical JSON.

## Worked example: tuning Hard

Hard, 5,000 battles per encounter, seed 1, greedy policy, party Joker/Skull/Panther/Mona:

| Encounter | Win rate | Verdict |
| --- | --- | --- |
| cendrillon + slime + diego | 100.0% | too easy |
| black-frost + quetzalcoatl + cendrillon | 87.4% | ok |
| fafnir + hereward + lucifer | 80.8% | ok |
| satan | 43.2% | ok |
| satanael | 2.4% | too hard |

Satanael is the outlier. Sweeping its damage (enemy St/Ma) and HP on Hard, 2,000 battles per cell:

| Tuning | Win rate |
| --- | --- |
| Hard as shipped | 1.9% |
| enemy stat x0.7 | 3.8% |
| enemy HP x0.85 | 4.4% |
| enemy HP x0.85 and stat x0.7 | 6.4% |

Finding: even a 30% cut to Satanael's damage plus 15% less HP only reaches about 6% for an expert player, so the fight is dominated by something other than raw numbers (the charged Megidolaon, the summoned rebels, or the HP pool). The next tuning step is a policy change or an engine rule experiment (for example a lower Megidolaon power), not another scale factor. This sim does not change any shipped constants; picking the final Hard numbers is a design decision for a follow-up.
