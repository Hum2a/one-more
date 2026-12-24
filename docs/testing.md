# Engine testing and the coverage gate

The battle engine (`src/engine/`) is pure and seeded, so it is tested without a browser.

## Layers

| File | What it covers |
| --- | --- |
| `src/engine/engine.test.ts` | Original rule tests and a greedy full-battle policy. |
| `src/engine/scenarios.test.ts` | One scenario per mechanic: every `Action` variant, every ailment, Baton Pass, Hold Up / All-Out, negotiation outcomes, barriers, instant kill, support skills, create options, serialisation guards. |
| `src/engine/effects.test.ts` | Effect primitives, buff stacking/caps/cleanse, ailment resist/Hunger/Forget, Baton Pass eligibility and All-Out scaling. |
| `src/engine/properties.test.ts` | 16 fast-check invariants over random parties, enemies, difficulties, seeds and action sequences (see below). |
| `scripts/engine-golden.test.mjs` | Golden seed 42 log and state hash. |
| `src/engine/test-utils.ts` | Test-only driver that turns a list of integers into legal actions. Excluded from coverage. |

### Property invariants

HP stays in `0..maxHp`; SP in `0..maxSp`; ammo and item stock never negative; the queue never empties and the active unit is a living unit on the phase's side; `won`/`lost`/`holdup` agree with who is standing; a finished battle ignores every action; same inputs give the same `hashState`; inputs are never mutated; `serialize`/`deserialize` round-trips every reachable state; resuming from a serialised mid-battle state matches playing straight through; One More never chains beyond one per enemy per turn slot; round and cumulative stats never decrease; Baton rank stays in `0..3`; ailment state is well formed; every candidate action is accepted and keeps the state serialisable; enemy phases always advance.

### No flaky tests

- Engine randomness is `rng(state)` (mulberry32 seeded from `state.rngState`). The engine bans `Math.random`, `Date` and `performance` in oxlint.
- Property tests pass a fixed `seed` to `fc.assert`, so the generated cases are identical on every run. To explore more locally, raise `NUM_RUNS` or change `FC_SEED` in `properties.test.ts`. A failure prints the fast-check `seed` and `path`; paste them into the `fc.assert` options to replay it.
- Scenario tests that need a rare outcome scan a bounded range of engine seeds and assert on the first seed that reaches it. The result is fixed for a given engine version.

## Coverage gate

```
npm run test:coverage     # vitest run --coverage; fails under the thresholds
npm run coverage:summary  # prints the per-file table (CI also writes it to the job summary)
```

- Provider: Vitest v8. Scope: `src/engine/**/*.ts`, excluding tests and `test-utils.ts`. UI and component tests are out of scope (see #17).
- Thresholds live in `vite.config.ts` under `test.coverage.thresholds`: lines 95, statements 95, functions 95, branches 90.
- Measured when the gate landed: lines 99.3%, statements 98.3%, functions 98.0%, branches 95.0%. The issue target is 90% lines; the floors sit just below the measured numbers so a change that removes a mechanic's tests fails CI, but unrelated refactors do not.
- Ratchet: when coverage rises, raise the floors in the same change. Do not lower them to land a change; add tests instead.
- CI (`.github/workflows/ci.yml`) runs `npm run test:coverage` in place of `npm run test`, then a `Engine coverage summary` step (always runs) appends the table to the job summary.
- `coverage/` is gitignored.

## Adding a rule

1. Add a scenario in `scenarios.test.ts`.
2. If the rule adds state, extend the relevant invariant in `properties.test.ts`.
3. If the log or hash changes on purpose, regenerate the golden file (see `AGENTS.md`).
