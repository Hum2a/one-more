# Runtime quality tiers

Settings persists the selected tier. `auto` resolves on each session from device memory and CPU concurrency, defaulting to medium when browser hints are unavailable. A reduced-motion preference caps auto at medium; separate reduced-motion CSS still controls motion. `?quality=low|medium|high|auto` overrides the session for debugging without changing the saved choice. A manual Settings choice wins over automatic detection and applies without reload.

| Tier | Particle scale | DPR cap | Shadows | Blur | Post effects |
| --- | ---: | ---: | --- | --- | --- |
| Low | 0.35 | 1 | Off | Off | Off |
| Medium | 0.7 | 1.5 | On | Off | Off |
| High | 1 | 2 | On | On | On |

`QUALITY_BUDGETS` in `src/lib/quality.ts` is the shared contract for #88's 3D renderer and future audio scheduling. The current 2D styles remove filters and shadows at low tier. Auto also checks whether a WebGL2 context can be created without a major performance caveat, then releases the temporary context. Where the optional Battery Status API is available, unplugged charge at 15% or below clamps to low (not a claim to detect OS battery-saver mode). Battle-frame sampling downgrades after three consecutive one-second windows with at least 25% of frame intervals over 22 ms; upgrades need eight consecutive windows with at most 5%, and never exceed the capability ceiling. Under-sampled or hidden windows are ignored. Manual choices do not start this observer. No GPU identifiers or battery data are stored or sent. The real low-end device benchmark remains outstanding.

The #51 default-auto keyless proxy is now supplemented by a separate fresh browser session with `?quality=low`; the perf-report artifact includes resolved tier, steps and strict 16.7 ms p95 frame budget. This proves the explicit low-tier path on the hosted desktop proxy only, never a phone or weak GPU.
