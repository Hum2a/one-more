# PvP Ruleset & Game Design (`docs/design/pvp.md`)

Status: Draft specification for `#99` (`[MP 02]`). Informs `#101` (hot-seat) and `#104` (authoritative match server). Original text only — no copied wiki/Atlus copy.

## 1. Design goals

- Preserve the signature rhythm of **One More** and **Baton Pass** while preventing first-turn snowballing.
- Make every match finish in roughly **8–15 minutes** (20–35 total actions per player).
- Keep every match **fair, deterministic, and skill-testing** under the server architecture in `docs/adr/0003-multiplayer-architecture.md`.

## 2. Turn model

### Chosen model: Alternating team-round turns with capped One More chains

1. At match start, a deterministic coin flip (seeded RNG, shown as a short banner) picks Player A or Player B as first attacker.
2. Each player takes turns acting with **one active unit** per turn slot (strictly alternating **A → B → A → B** by unit slot order, or sorted by Agility within a round for fairness — see Open Questions §7).
3. Hitting a **Weakness** or **Critical** knocks the target `Down` and grants **One More** (same player acts again).
4. **Anti-snowball cap for PvP:**
   - Maximum **2 One More** actions per turn (i.e. up to 3 attacks total before passing control), unless a **Baton Pass** hands off.
   - **Baton Pass** resets the acting unit to a different standing ally, granting a smaller PvP damage/heal bonus (**+10% / +20% / +30%** by chain depth, capped at depth 3).
   - **Knockdown immunity:** a unit that was already knocked `Down` and stood back up cannot be knocked `Down` again by the *same element* until the start of the opposing player's next full round. (Prevents infinite single-target stun-lock.)
5. **All-Out Attack (modified):** available when all living opposing units are `Down`. Deals high scaled Almighty damage and **ends the turn immediately**, standing survivors back up with knockdown immunity for one round.
6. **Hold Up:** triggers automatically when all living opponents are `Down`; in PvP the player chooses between **All-Out Attack** or **Pass / Recover** (small team SP restore). Negotiation and money/item demands are disabled.

## 3. Team construction & match rules

| Rule | PvP Standard |
| --- | --- |
| Team size | **4 units** per player (no mid-match reserves except Wild Card Persona switching). |
| Level cap | Fixed equalised level (**Lv 50** normalised stats via engine scaling, or shared template stats from `content/`). |
| Duplicate units | **Unique species/thief** per team (no duplicate party members). |
| Persona switching | Allowed **once per turn** on the leader unit (Wild Card), mirroring `src/engine/persona.ts`. |
| Items | **Limited shared pouch** (e.g. 2 small HP items, 1 SP item, 1 ailment cure — no full-revive spam). |
| Escape | **Disabled** (replaced by explicit **Forfeit** action). |
| Negotiation | **Disabled** (no shadow recruitment or extortion between humans). |
| Pre-match bans | Optional **Draft mode** (each player bans 1 Persona/unit before picking 4); **Open Pick** for Quick/Hot-seat. |

## 4. Timers, AFK, forfeit, and tiebreaks

- **Turn timer:** **45 seconds** per decision window (+ **60 seconds** personal time bank for the whole match).
- **Timeout action:** if the clock hits zero, the server automatically plays **Guard** (or passes if in Hold Up).
- **AFK forfeit:** **2 consecutive timeouts** marks the player as forfeited after a 15-second disconnect grace window (`#109`).
- **Round limit & tiebreak:**
  - Hard cap: **20 full rounds** (sudden death triggers at Round 16: all healing halved, damage +20%).
  - If Round 20 ends with units standing on both sides, winner is decided by:
    1. Most living units.
    2. Highest total remaining HP % across the team.
    3. Total damage dealt across the match.
    4. Exact tie → **Draw** (no forced coin-flip loss).

## 5. Complete mechanic matrix (`src/engine/`)

| Mechanic | Module | PvP Status | Notes |
| --- | --- | --- | --- |
| Physical / Elemental damage | `damage.ts` | **Kept** | Same deterministic formula. |
| Weaknesses / Resist / Null / Repel / Drain | `affinity.ts` | **Kept (hidden until revealed)** | Server redacts unknown affinities per viewer. |
| One More (on Weak / Crit) | `turn.ts` | **Modified** | Capped at 2 bonus actions per turn; knockdown immunity after stand-up. |
| Baton Pass | `baton.ts` | **Modified** | Chain bonus tuned to +10% / +20% / +30% (max depth 3). |
| All-Out Attack | `turn.ts` | **Modified** | Scaled Almighty damage; ends turn and clears opponent `Down` state. |
| Hold Up | `turn.ts` | **Modified** | Choices: All-Out Attack or small team SP restore. |
| Negotiation (recruit / money / item) | `negotiation.ts` | **Disabled** | Not applicable to human vs human. |
| Escape / flee | `actions.ts` | **Disabled** | Replaced by explicit Forfeit. |
| Persona switching (Wild Card) | `persona.ts` | **Kept** | Once per turn on leader; reserve stock hidden until revealed. |
| Ailments (Sleep, Confusion, Rage, etc.) | `ailments.ts` | **Modified** | Hard-CC duration capped at 2 turns; immunity for 1 turn after recovery. |
| Buffs / Debuffs (Tarukaja, Rakunda, etc.) | `buffs.ts` | **Kept** | Standard 3-turn duration, stackable cap ±1 tier. |
| Items / Wallet | `wallet.ts`, `actions.ts` | **Modified** | Fixed fair PvP pouch; no gold/shop farming advantage. |
| Passive skills & effects | `effects.ts`, `skills.ts` | **Kept** | Audited against balance sim (`#33`) for outlier combos. |
| Single-player AI | `ai.ts` | **Disabled in PvP** | Reused only for optional practice vs bot or timeout fallback (`Guard`). |
| Seeded RNG & replay log | `rng.ts`, `serialize.ts` | **Kept (seed hidden live)** | Revealed only in post-match replay export. |
| Weakness memory | `selectors.ts` | **Kept (per player)** | Tracks only what *that* player has discovered in the match. |

## 6. Three full example turns

### Turn 1 — Player A opens with a weakness probe + Baton Pass
1. **State:** All 8 units standing; opponent affinities hidden to A.
2. **A (Leader) → Casts Fire skill on B's Slot 2:** hits **Weak**, deals damage, knocks Slot 2 `Down`. **One More #1** triggered; Slot 2's Fire weakness is now revealed in A's projection.
3. **A → Baton Pass to A Slot 3 (chain depth 1, +10%):** A Slot 3 casts **Ice skill on B's Slot 1**: neutral hit (no knock-down).
4. **Result:** Chain ends cleanly; control passes to **Player B**. Server increments `stateVersion`, persists action log, emits redacted events to both clients.

### Turn 2 — Player B punishes with an ailment & buff setup
1. **State:** B's Slot 2 is `Down` (stands up at the start of B's round with Fire knockdown immunity for 1 round).
2. **B (Leader) → Casts Team Defence Up (3 turns):** reduces incoming damage and sets up survival.
3. **B → Next active unit? No — alternating turn ends after B's single action** (or if B hits a Crit on A Slot 3, B earns **One More #1** and casts a healing skill on B Slot 2).
4. **Result:** Control returns to **Player A**. Both timers reset to 45 s.

### Turn 3 — Player A completes a Hold Up & All-Out Attack
1. **State:** Two of B's units already weakened; B Slot 4 is `Down` from prior pressure.
2. **A → Hits B's last standing unit with a Crit:** target knocked `Down`. **All living opponents are now `Down` → Hold Up triggers.**
3. **A chooses All-Out Attack:** deals scaled Almighty damage to B's entire team, knocking out Slot 2 and leaving Slots 1/3/4 standing (no longer `Down`, with 1-round knockdown immunity).
4. **Result:** Turn ends immediately; control passes to **Player B** with 3 living units vs A's 4.

## 7. Balance plan (`docs/balance-sim.md` / `#33`)

- Add a PvP mirror mode to the existing simulator (`tsconfig.sim.json`) pitting heuristic bots across **1,000+ seeded matches** per ruleset tweak.
- Track: first-player win rate (target **47–53%**), average match length (target **8–15 min / 20–35 actions per side**), All-Out Attack frequency, and unit/skill pick-to-win-rate outliers (> 60% win rate triggers tuning).

## 8. Open design questions for owner sign-off

1. **Initiative model:** strict team alternation (`A → B → A → B`) vs Agility-sorted individual unit order? *(Spec defaults to alternating for clarity and lower timer wait.)*
2. **Draft format:** should Quick/Casual also allow 1-ban per side, or keep bans exclusively for Ranked (`#108`)?
3. **Item pouch:** should items be allowed at all in Ranked PvP, or completely disabled in Ranked and kept in Casual/Hot-seat?
4. **Ailment cap:** confirm whether hard-CC (Sleep/Fear) should be capped at 1 turn vs 2 turns in competitive play.
