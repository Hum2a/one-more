# Skill effect primitives

Skills in `content/skills.json` resolve through composable primitives. Set `effects` on a skill to author behaviour as data. If `effects` is omitted, the engine compiles the same primitives from the legacy `kind` fields (`damage`, `heal`, `buff`, …) so existing skills keep parity.

The resolver lives in `src/engine/effects.ts`. It is pure, seeded, and emits the same `BattleEvent` kinds the UI already animates.

## Catalogue

| `type` | Fields | What it does |
| --- | --- | --- |
| `damage` | `element`, `power`, `hits`, `critBonus`, `ailment`, `ailmentChance` | Accuracy, affinities, Charge/Concentrate, multi-hit, knockdown, elemental riders |
| `heal` | `power`, `fromDamage` | Restore HP (Baton Pass ranks boost party heals). `fromDamage` is a 0–1 drain of damage just dealt |
| `revive` | `ratio` | Raise a KO'd ally; default half HP |
| `ailment` | `ailment`, `chance` | Apply one status. One ailment at a time; resist/null passives apply |
| `cureAilment` | `ailments?` | Patra family (Hunger is Amrita-only unless listed) |
| `buff` | `stat`, `delta`, `turns` | Stage ±1 toward a cap of ±2; reapply refreshes duration |
| `cleanse` | `of`: `buffs` \| `debuffs` \| `all` | Dekaja / Dekunda / full wipe. Does not touch Charge, Concentrate, or barriers |
| `sp` | `amount` | Positive restores SP; negative drains it |
| `charge` | `chargeKind` | Next physical or magic hit is 2.5× |
| `barrier` | `barrierKind` | Tetrakarn / Makarakarn |
| `instant` | `element`, `chance` | Hama / Mudo family |
| `if` | `when`, `do`, `else?` | `weak`, `ailment`, or `hpBelow` |

## Authoring a new skill

1. Add a row in `content/skills.json` with `kind` (for menus) and an optional `effects` array.
2. Combine primitives — a drain is `damage` then `heal` with `fromDamage: 1`.
3. Add a scenario in `src/engine/effects.test.ts` (or `scenarios.test.ts`).
4. Bump `CONTENT_VERSION` if the table changed.

Do not teach the engine a new `kind` branch unless the primitive catalogue is missing the behaviour.

## Numeric notes (buffs)

| Change | Was | Now |
| --- | --- | --- |
| Stage cap | ±1 | ±2 |
| Duration | 3 turns | 3 turns, refreshed on reapply |
| Attack per stage | +40% | unchanged (so +2 is +80%) |
| Defence per stage | −30% incoming | unchanged |
| Agility per stage | +8 hit / −8 evade, +25% turn speed | unchanged |
