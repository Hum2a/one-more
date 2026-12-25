# Co-op raid board (#112)
The existing server-only `RaidRoom` owns all battle state, version, action IDs and deadlines. The board renders a redacted per-member projection and its command options; the same server-side list validates action IDs, ownership, skill membership, ammo/cost, legal side/targets, heal/revive, Baton and Hold Up before the engine can consume a turn. Wrong-target or unowned-skill requests leave persisted state unchanged. No player identity is accepted in the submission payload; the injected controller owns that context.

The local-only adapter closes over the actual authority, supplies separate seat views, records a bounded public event log, and allows its trusted host to advance deadlines and replace/reconnect disconnected seats. The React board exposes 2D status cards, HP/SP, current actor, owner and AI replacement, turn time, target confirmation, command costs and recent events. No app entry, multiplayer flag, live URL, account provider, loot or wallet changes were added. The only demo is a Vite-dev browser-test fixture at `/e2e/fixtures/raid-board.html`; the production build does not include it. There is no 3D runtime feature dependency: the separate #192/#198 stack can offer a renderer later with the same redacted presentation contract; no unverified adapter is activated.

## Reproduce
- `npm run test -- src/worker/raidRoom.test.ts src/worker/raidCommands.test.ts src/raid/localRaid.test.ts`
- `npm run test -- scripts/raid-board-browser.test.mjs` with the CI-pinned Chromium installed.
- Start Vite through `npm run dev` and open the fixture locally; choose Seat 1–4 to control separate local members. Disconnect/reconnect/advance-host-clock are fixture-only controls.

## Deterministic balance smoke
The local controller policy used only projected choices (healing/revive when necessary, gun then normal attack, All-Out if available) against the easy Gilded Automaton. Seeds 47 and 83 for each party size and one optional AI substitute: all 12 scenarios won and repeated identically; every connected human acted, and disconnected seats never submitted actions. Transitions:
| Players | Seed 47 all human / AI fill | Seed 83 all human / AI fill |
| --- | --- | --- |
| 2 | 18 / 21 | 18 / 21 |
| 3 | 24 / 23 | 25 / 24 |
| 4 | 20 / 28 | 22 / 18 |

This is a finite deterministic smoke, not broad difficulty balancing or a remotely authenticated multi-device test deployment. Server transport/reconnect persistence, provider auth, live economy/rewards and actual 3D rendering stay gated and out of this change.
