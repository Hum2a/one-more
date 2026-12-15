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
