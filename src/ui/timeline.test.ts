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

  it('uses actual scheduling time and preserves elapsed time when speed changes', () => {
    const { timeline, advance } = harness()
    const first = vi.fn()
    const second = vi.fn()
    timeline.schedule('a', 'text', 100, first)
    advance(40)
    timeline.schedule('b', 'audio', 100, second)
    timeline.setSpeed(2)
    advance(30)
    expect(first).toHaveBeenCalledOnce()
    expect(second).not.toHaveBeenCalled()
    advance(20)
    expect(second).toHaveBeenCalledOnce()
  })

  it('runs same-frame callbacks in chronological order and honours cancellation', () => {
    const { timeline, advance } = harness()
    const output: string[] = []
    timeline.schedule('late', 'text', 200, () => output.push('late'))
    timeline.schedule('early', 'motion', 100, () => { output.push('early'); timeline.cancel('late') })
    timeline.schedule('turn', 'turn', 150, () => output.push('turn'))
    advance(250)
    expect(output).toEqual(['early', 'turn'])
  })

  it('cancels cosmetic cues without skipping an authorised turn', () => {
    const { timeline, advance } = harness()
    const cosmetic = vi.fn()
    const turn = vi.fn()
    timeline.schedule('audio', 'audio', 90, cosmetic)
    timeline.schedule('turn', 'turn', 100, turn)
    timeline.cancelTrack('audio')
    advance(100)
    expect(cosmetic).not.toHaveBeenCalled()
    expect(turn).toHaveBeenCalledOnce()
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
