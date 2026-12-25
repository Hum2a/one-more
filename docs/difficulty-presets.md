# Difficulty presets

Story and Merciless extend the existing Easy, Normal and Hard settings. The selected preset is stored in the battle state, save progress and replay setup. Enemy HP, Strength and Magic scale by 0.70, 0.85, 1.00, 1.18 and 1.35 respectively. Enemy weakness seeking also increases across the five presets. Rewards and negotiation odds change with the preset.

## Initial targets and baseline

These are *targets for the Satan encounter with the simulator's greedy party policy*, not promises for every team or mode. A later balance pass should check a wider encounter set and human play.

| Preset | Target win rate | Baseline, 200 seeds |
| --- | ---: | ---: |
| Story | 85–95% | 90.0% |
| Easy | 75–90% | 82.5% |
| Normal | 55–70% | 63.0% |
| Hard | 35–50% | 44.0% |
| Merciless | 15–30% | 19.5% |

Command: `npm run sim -- --n 200 --workers 0 --enemies satan --sweep difficulty=story,easy,normal,hard,merciless --format table` (seed 1, greedy policy). The two-shadow quick encounter `slime,jack-frost` remained at 99–100% wins across presets in the same 200-seed sweep; it needs separate encounter tuning.

Custom sliders and composable challenge modifiers are still pending for #93.
