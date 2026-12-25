import { describe, expect, it, vi } from 'vitest'
import { PresentationTimeline, type FrameClock } from './timeline'

function harness() {
  let time = 0
  let nextId = 0
  const frames = new Map<number, (now: number) => void>()
  const clock: FrameClock = {
    now: () => time,
    request: (callback) => { const id = ++nextId; frames.set(id, callback); return id },
    cancel: (id) => { frames.delete(id) },
  }
  const timeline = new PresentationTimeline(clock)
  const advance = (ms: number) => {
    time += ms
    const pending = [...frames.values()]
    frames.clear()
    for (const frame of pending) frame(time)
  }
  return { timeline, advance, frames }
}

describe('presentation timeline', () => {
  it('plays independent tracks in due order and replaces matching keys', () => {
    const { timeline, advance } = harness()
    const output: string[] = []
    timeline.schedule('popup', 'text', 100, () => output.push('old'))
    timeline.schedule('popup', 'text', 100, () => output.push('text'))
    timeline.schedule('camera', 'camera', 200, () => output.push('camera'))
    advance(100)
    expect(output).toEqual(['text'])
    advance(100)
    expect(output).toEqual(['text', 'camera'])
  })

  it('supports 2x, 4x, pause and skip without firing cancelled cues', () => {
    const { timeline, advance, frames } = harness()
    const done = vi.fn()
    timeline.schedule('motion', 'motion', 400, done)
    timeline.setSpeed(2)
    advance(100)
    timeline.setPaused(true)
    advance(1000)
    expect(done).not.toHaveBeenCalled()
    timeline.setPaused(false)
    timeline.setSpeed(4)
    advance(50)
    expect(done).toHaveBeenCalledOnce()
    timeline.schedule('vfx', 'vfx', 500, done)
    timeline.skip()
    expect(done).toHaveBeenCalledTimes(2)
    expect(frames.size).toBe(0)
  })

  it('disposes pending callbacks on unmount', () => {
    const { timeline, advance } = harness()
    const done = vi.fn()
    timeline.schedule('audio', 'audio', 100, done)
    timeline.dispose()
    advance(200)
    expect(done).not.toHaveBeenCalled()
  })
})
