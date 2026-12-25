/** A presentation-only clock. Engine state is committed before tracks are scheduled. */
export interface FrameClock {
  now(): number
  request(callback: (now: number) => void): number
  cancel(id: number): void
}

export const browserFrameClock: FrameClock = {
  now: () => performance.now(),
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
}

export type TimelineTrack = 'motion' | 'vfx' | 'text' | 'audio' | 'camera' | 'turn'

interface Cue {
  track: TimelineTrack
  remaining: number
  callback: () => void
}

/** One requestAnimationFrame loop for all pending presentation cues. */
export class PresentationTimeline {
  private cues = new Map<string, Cue>()
  private frame: number | null = null
  private last = 0
  private speed = 1
  private paused = false

  private clock: FrameClock

  constructor(clock: FrameClock) { this.clock = clock }

  schedule(key: string, track: TimelineTrack, durationMs: number, callback: () => void): void {
    this.cancel(key)
    if (durationMs <= 0) { callback(); return }
    this.cues.set(key, { track, remaining: durationMs, callback })
    this.arm()
  }

  setSpeed(multiplier: number): void {
    if (multiplier <= 0 && multiplier !== Infinity) throw new RangeError('Speed must be positive')
    if (multiplier === Infinity) { this.skip(); return }
    this.speed = multiplier
  }

  setPaused(paused: boolean): void {
    this.paused = paused
    if (paused && this.frame !== null) { this.clock.cancel(this.frame); this.frame = null }
    this.last = this.clock.now()
    if (!paused) this.arm()
  }

  cancel(key: string): void {
    this.cues.delete(key)
    if (!this.cues.size && this.frame !== null) { this.clock.cancel(this.frame); this.frame = null }
  }

  skip(track?: TimelineTrack): void {
    const due = [...this.cues].filter(([, cue]) => !track || cue.track === track)
    for (const [key] of due) this.cues.delete(key)
    if (!this.cues.size && this.frame !== null) { this.clock.cancel(this.frame); this.frame = null }
    for (const [, cue] of due) cue.callback()
  }

  dispose(): void {
    this.cues.clear()
    if (this.frame !== null) this.clock.cancel(this.frame)
    this.frame = null
  }

  private arm(): void {
    if (this.paused || this.frame !== null || !this.cues.size) return
    this.last = this.clock.now()
    this.frame = this.clock.request(this.tick)
  }

  private tick = (now: number): void => {
    this.frame = null
    const elapsed = Math.max(0, now - this.last) * this.speed
    this.last = now
    const due: Cue[] = []
    for (const [key, cue] of this.cues) {
      cue.remaining -= elapsed
      if (cue.remaining <= 0) { this.cues.delete(key); due.push(cue) }
    }
    for (const cue of due) cue.callback()
    this.arm()
  }
}
