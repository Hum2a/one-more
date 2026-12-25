# Runtime quality tiers

Settings persists the selected tier. `auto` resolves on each session from device memory and CPU concurrency, defaulting to medium when browser hints are unavailable. A reduced-motion preference caps auto at medium; separate reduced-motion CSS still controls motion. `?quality=low|medium|high|auto` overrides the session for debugging without changing the saved choice. A manual Settings choice wins over automatic detection and applies without reload.

| Tier | Particle scale | DPR cap | Shadows | Blur | Post effects |
| --- | ---: | ---: | --- | --- | --- |
| Low | 0.35 | 1 | Off | Off | Off |
| Medium | 0.7 | 1.5 | On | Off | Off |
| High | 1 | 2 | On | On | On |

`QUALITY_BUDGETS` in `src/lib/quality.ts` is the shared contract for #88's 3D renderer and future audio scheduling. The current 2D styles remove filters and shadows at low tier. No GPU hint, battery saver detection, measured frame-drop hysteresis, or low-end device benchmark is included in this slice; those remain necessary for #56.
