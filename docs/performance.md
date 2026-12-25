# Performance baseline

Measured lab for the 2D battle before animation, 3D, or multiplayer work. `npm run perf` replays a seeded quick battle in headless Chromium and writes `perf-report.json` (gitignored). CI uploads that file as the `perf-report` artefact. The numbers are not a required check.

The harness is a desktop proxy (headless Chromium, 430×932). The 60 fps budget is the mid-range phone target. A phone lab is out of scope.

## Scenario

- URL `/?perf=42` starts a normal-difficulty quick battle with seed `42` and the default party (Joker, Skull, Panther, Mona). Audio is muted. The same seed always builds the same enemy team.
- The script clicks **Attack**, then the first living enemy, up to eight times. On a Hold Up it clicks **All-Out Attack!**.
- The dev overlay is not part of this run. Production builds omit it. Frame stats come from a probe the script installs before navigation.

## Budgets and the first recorded run

Recorded on the agent machine with a keyless production build (`vite preview`, no licence key, empty art frames). Re-run `npm run perf` to refresh the JSON; do not treat a one-millisecond move as a regression until a later ticket makes the report a gate.

| Metric | Target | This run |
| --- | --- | --- |
| Frame time, p95 | ≤ 16.7 ms (60 fps on a mid-range phone) | 16.8 ms (mean 16.7 ms, about 59.9 fps) |
| Input to next paint, p95 | < 100 ms | 31 ms (16 samples, mean 30.2 ms) |
| Long tasks during the script | recorded, no gate | 0 |
| LCP | ≤ 2.5 s | 104 ms |
| FCP | recorded | 104 ms |
| TTFB | recorded | 2.2 ms (local preview) |
| CLS | ≤ 0.1 | 0.0273 |
| First-load JS, gzip | ≤ 200 KB | 94.7 KB (`dist` JS 310 KB raw) |
| First-load CSS, gzip | recorded | 6.3 KB (26 KB raw) |
| JS heap | recorded when Chromium exposes it | 10 MB used / 10 MB total (`performance.memory`; headless builds sometimes report a placeholder) |

The p95 frame time sits 0.1 ms over the 60 fps line because a few frames landed on the next vsync (max 33.4 ms). Input, LCP, CLS, and gzipped JS are inside the targets on this desktop proxy. Layout shift was higher on a longer 24-attack sample in an earlier pass (CLS 0.486); the eight-attack script stayed under 0.1. Both are notes for a follow-up, not fixes in this ticket.

## Dev overlay

`npm run dev` mounts a HUD (`#one-more-perf-overlay`) with FPS, the latest frame time, long-task count, JS heap, and input-to-paint. `src/main.tsx` loads it only when `import.meta.env.DEV` is true. The production bundle must not contain the marker `one-more-perf-overlay`. CI greps `dist` for that string and fails the `ci` job if it appears.

## Input latency and arena render audit (#55)

- Battle buttons keep native click activation, including keyboard and assistive technology. `touch-action: manipulation` removes the double-tap zoom delay while retaining panning and pinch zoom. Activating battle actions on pointer-down would commit accidental taps before a scroll/cancel, so activation remains on native click.
- Arena cards, the backdrop, and HP/SP bars are memoized. Stable action callbacks and per-unit animation inputs allow untouched cards to bail out when cosmetic effects appear or expire. Changed state, targets, keyboard position and handlers still invalidate the memo. The regression test models a six-unit arena and asserts a two-card invalidation (actor and target) rather than six for effect appearance and expiry. The hosted geometry browser suite additionally mounts the real arena cards through the production memo comparator and counts actual React renders against an un-memoized control: six mounts for both, two versus six updates at effect appearance and expiry. This is an isolated React render regression, not a full-game device profiler trace. Engine updates still render as urgent; wrapping commands or targeting updates in a transition would delay feedback or present stale legal actions.
- Bar fill transitions use a left-anchored horizontal transform instead of animated width. Popup motion already uses translation/scale and opacity; no forced layout reads are introduced. The log's scroll-height read remains tied to new log entries, not cosmetic timer ticks.

Verify with `npm run test -- src/components/combat.test.ts`, then run the existing seeded `npm run perf` harness for input-to-paint and long tasks. The original keyless desktop-proxy baseline above is not evidence for a real low-end phone. Hosted seeded keyless proxy CI run 51796802342 on #55 recorded input-to-paint p95 33.5 ms (<100), zero long tasks, frame p95 16.8 ms (target 16.7, missed), LCP 244 ms and CLS 0.0101 over eight attacks. Actual physical budget-device validation remains outstanding; this is the #51 lab proxy.
