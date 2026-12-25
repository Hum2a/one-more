# Presentation timeline contract

`src/ui/timeline.ts` owns battle presentation time. The engine commits the next state before `useBattleFx` schedules cues. A cue is identified by a stable key and a track (`motion`, `vfx`, `text`, `audio`, `camera`, `turn`). Reusing a key replaces the previous cue. All tracks share the same frame clock and speed multiplier. Skip cancels pending cues; callbacks cannot mutate combat outcomes except the `turn` track, which schedules the next already-authorized enemy or auto turn.

The 3D renderer can use a `camera` cue from this scheduler for shot completion and cancel it on unmount. Its camera pose and interpolation remain in the 3D package. The audio layer can use an `audio` cue for timed playback; licensed audio still comes only from the existing asset package. Reduced-motion treatment belongs in the track producer: remove motion and camera paths or schedule them at zero duration, while preserving text announcements. Unit tests can inject a `FrameClock` and advance it without wall-clock timers.

This PR establishes the scheduler and migrates current battle effect cleanup plus turn pacing. Per-event sequences, camera shots, audio cue scheduling, a frame budget measurement during All-Out, and visual verification still need follow-up before #52 is closed.
