# Juice (hit-stop, shake, flash, haptics)

Triggered from battle events in `src/ui/useBattleFx.ts` via `src/lib/juice.ts`. The 2D arena (`BattleScreen`) applies CSS classes; a future 3D renderer should read the same `juice` object.

## Profiles

| Event | Shake | Hit-stop | Flashes | Vibrate |
| --- | --- | --- | --- | --- |
| Weakness / technical | medium | 70ms | 1 | short double |
| Critical | heavy | 110ms | 2 | heavier |
| Knock down | medium-heavy | 90ms | 1 | pulse |
| All-Out | heavy | 140ms | 2 | patterned |
| Boss hit | medium-heavy | 100ms | 1 | pulse |

## Safeguards

- `prefers-reduced-motion: reduce` disables shake, hit-stop, flash and vibration.
- Battle speed **instant** disables hit-stop and shake (SFX for win/lose still fire).
- Master **Juice On/Off** on the battle tools row (persisted at `one-more:juice`). Settings **Effects** (`prefs.effectsOn`) also disables juice. Individual flags (`shake`, `hitStop`, `flash`, `haptics`) and `intensity` (0–1) live in the juice object.
- Flash rate is capped at **3 per second** (`FLASH_MAX_PER_SEC`) so the overlay cannot strobe.
- Hit-stop pauses CSS animations on `.arena.hit-stop` and extends the presentation timers by the same duration so SFX (played at impact) stay aligned with the timeline.

Audio is not paused during hit-stop: the cue starts with the freeze.
