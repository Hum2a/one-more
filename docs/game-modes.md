# Game modes and progression

The home menu exposes Palace campaign, Mementos, Profile, and Challenges.
Normal quick/wave/boss battles continue to work independently. All persistent
progress is local and travels with the save export. Nothing is sent to an online
leaderboard by the current build.

## Palace

A run locks the starting roster and preset, then draws five deterministic floors
from its uint32 seed and current content version. Encounters carry HP/SP and
remaining run supplies; run yen is independent from the home shop. Treasure
and the safe room sit between fights. Rest restores 50% HP/45% SP (and raises
alert); pressing on reduces it. Regular encounters at 60%+ alert add an enemy.
The fifth floor ends with the guardian. The safe room offers item purchases and
a choice of next encounter Persona where owned. Your current room and actual
battle are saved automatically, and can be resumed from the Palace menu.
Party bond progress follows the completion of each room and battle.

The original Normal greedy-policy simulation recorded 70/100 complete wins
(seeds 1–100). See the current deterministic unit tests in
`src/modes/palaceSession.test.ts` for full-run, carry, and save-resume checks.

## Mementos

Procedural depth uses the same seed and content identity each time; floors
include ordinary/elite groups, rest/shop nodes, and a guardian every fifth
depth. Every cleared floor offers one of two deterministically selected relics.
Mutators restrict recovery item availability, raise enemy Strength/Magic or
reduce rest recovery. Relics change the next floor's resources, rest benefit,
or preview. Progress can be resumed; a defeat/escape ends the run. Every
fifth depth permits a successful exit, or continuing deeper. Enemies scale
further after depth 10. Local depth records unlock extra starting medicine,
a starter Persona choice, and a Deep Diver title. Opt-in telemetry records
depth locally; no identifying data is uploaded.

## Team and profile

Team codes are versioned id-only JSON and never grant inventory, assets, or
earned progression. They hold one to four unique roster members, equipment,
a starting Joker Persona, a restricted stock and selected learned skills.
The applying player must own the items and already have the selected
Persona/skills. Named presets travel with save slots. The offline profile
tracks career/mode wins, recruitment, play time (approximate visible time),
achievements, earned titles and an original accent. The alternate backdrop
uses an existing licensed package slot only and gracefully falls back if
unavailable.

## Shared challenges and future leaderboards

Our definitions derive from UTC date, content version/hash and kind:
daily rotates at UTC midnight, weekly/rush on UTC Monday. Challenge parties,
modifiers and encounters are fixed. Boss rush carries depleted resources with
40% HP/45% SP breather and earned XP between its three encounters. Profile
progression does not change an official challenge seed or initial team.
Personal bests and in-progress challenge logs are local; a result card and
replay JSON can be exported after a victory.

Server integration must call `verifyChallengeLog(date, kind, steps)` with the
official date/kind and bounded submitted actions. It rebuilds the challenge
using the current trusted content identity and computes a score only for a
valid completed win; it never accepts a submitted score, team, seed, or
claimed result. The authenticated account identifier must come from the
server session, never the replay. The future Worker route needs accounts,
authenticated storage, replay version compatibility, idempotent record
writes and safe rate limits (#103/#110). Those production routes are not
enabled by this change; local offline play does not require them.

No licensed assets or audio are included in this source change. Keyless tests
use neutral/empty artwork frames.
