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
  due: number
  callback: () => void
}

/** One requestAnimationFrame loop, using virtual time rather than wall-clock delays. */
export class PresentationTimeline {
  private cues = new Map<string, Cue>()
  private frame: number | null = null
  private anchor: number
  private elapsed = 0
  private speed = 1
  private paused = false

  private clock: FrameClock

  constructor(clock: FrameClock) { this.clock = clock; this.anchor = clock.now() }

  private time(now = this.clock.now()): number {
    return this.elapsed + (this.paused ? 0 : Math.max(0, now - this.anchor) * this.speed)
  }

  schedule(key: string, track: TimelineTrack, durationMs: number, callback: () => void): void {
    this.cancel(key)
    if (durationMs <= 0) { callback(); return }
    this.cues.set(key, { track, due: this.time() + durationMs, callback })
    this.arm()
  }

  setSpeed(multiplier: number): void {
    if (!(multiplier > 0)) throw new RangeError('Speed must be positive')
    if (multiplier === Infinity) { this.skip(); return }
    const now = this.clock.now()
    this.elapsed = this.time(now)
    this.anchor = now
    this.speed = multiplier
  }

  setPaused(paused: boolean): void {
    if (paused === this.paused) return
    const now = this.clock.now()
    this.elapsed = this.time(now)
    this.anchor = now
    this.paused = paused
    if (paused && this.frame !== null) { this.clock.cancel(this.frame); this.frame = null }
    if (!paused) this.arm()
  }

  cancel(key: string): void {
    this.cues.delete(key)
    this.cancelIdleFrame()
  }

  cancelTrack(track: TimelineTrack): void {
    for (const [key, cue] of this.cues) if (cue.track === track) this.cues.delete(key)
    this.cancelIdleFrame()
  }

  skip(track?: TimelineTrack): void {
    this.runDue([...this.cues].filter(([, cue]) => !track || cue.track === track))
    this.cancelIdleFrame()
  }

  dispose(): void {
    this.cues.clear()
    this.cancelIdleFrame()
  }

  private cancelIdleFrame(): void {
    if (!this.cues.size && this.frame !== null) { this.clock.cancel(this.frame); this.frame = null }
  }

  private arm(): void {
    if (this.paused || this.frame !== null || !this.cues.size) return
    this.frame = this.clock.request(this.tick)
  }

  private runDue(due: [string, Cue][]): void {
    due.sort((a, b) => a[1].due - b[1].due)
    for (const [key, cue] of due) {
      // A previous callback may cancel or replace another due cue.
      if (this.cues.get(key) !== cue) continue
      this.cues.delete(key)
      cue.callback()
    }
  }

  private tick = (now: number): void => {
    this.frame = null
    const time = this.time(now)
    this.runDue([...this.cues].filter(([, cue]) => cue.due <= time))
    this.arm()
  }
}
