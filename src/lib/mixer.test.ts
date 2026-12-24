import { describe, expect, it } from 'vitest'
import { fillNoise } from './audio'
import { defaultAudioSettings } from './audioSettings'
import {
  AUDIO_RNG_SEED, DUCK_ATTACK, DUCK_HOLD, DUCK_LEVEL, DUCK_RELEASE, MASTER_TRIM,
  bindAudioUnlock, createAudioEngine, mulberry32,
  type AudioBufferLike, type AudioContextLike, type AudioNodeLike, type AudioParamLike, type BufferSourceLike, type DynamicsCompressorLike, type GainNodeLike,
} from './mixer'

interface Scheduled {
  type: 'set' | 'linear' | 'cancel'
  value: number
  time: number
}

interface MockParam extends AudioParamLike {
  events: Scheduled[]
}

interface MockNode extends AudioNodeLike {
  connections: AudioNodeLike[]
}

interface MockGain extends GainNodeLike, MockNode {
  gain: MockParam
}

interface MockLimiter extends DynamicsCompressorLike, MockNode {
  threshold: { value: number }
  knee: { value: number }
  ratio: { value: number }
  attack: { value: number }
  release: { value: number }
}

interface MockSource extends BufferSourceLike, MockNode {
  startTimes: number[]
}

interface MockContext extends AudioContextLike {
  currentTime: number
  state: string
  destination: MockNode
  gains: MockGain[]
  compressors: MockLimiter[]
  sources: MockSource[]
  resumeCount: number
  suspendCount: number
}

function param(initial: number): MockParam {
  const events: Scheduled[] = []
  const node: MockParam = {
    value: initial,
    events,
    setValueAtTime(value, time) {
      events.push({ type: 'set', value, time })
      node.value = value
    },
    linearRampToValueAtTime(value, time) {
      events.push({ type: 'linear', value, time })
    },
    cancelScheduledValues(time) {
      events.push({ type: 'cancel', value: 0, time })
    },
  }
  return node
}

function createMockContext(): MockContext {
  const destination: MockNode = { connections: [], connect(dest) { this.connections.push(dest); return dest } }
  const ctx: MockContext = {
    currentTime: 0,
    state: 'suspended',
    destination,
    gains: [],
    compressors: [],
    sources: [],
    resumeCount: 0,
    suspendCount: 0,
    createGain() {
      const gain: MockGain = {
        gain: param(1),
        connections: [],
        connect(dest) { this.connections.push(dest); return dest },
      }
      ctx.gains.push(gain)
      return gain
    },
    createDynamicsCompressor() {
      const limiter: MockLimiter = {
        threshold: { value: 0 },
        knee: { value: 0 },
        ratio: { value: 1 },
        attack: { value: 0 },
        release: { value: 0 },
        connections: [],
        connect(dest) { this.connections.push(dest); return dest },
      }
      ctx.compressors.push(limiter)
      return limiter
    },
    createBufferSource() {
      const source: MockSource = {
        buffer: null,
        loop: false,
        connections: [],
        startTimes: [],
        playbackRate: { value: 1 },
        connect(dest) { this.connections.push(dest); return dest },
        start(when = 0) { source.startTimes.push(when) },
        stop() { /* mock */ },
      }
      ctx.sources.push(source)
      return source
    },
    resume() {
      ctx.resumeCount += 1
      ctx.state = 'running'
      return Promise.resolve()
    },
    suspend() {
      ctx.suspendCount += 1
      ctx.state = 'suspended'
      return Promise.resolve()
    },
  }
  return ctx
}

function visibility() {
  const listeners = new Set<() => void>()
  return {
    hidden: false,
    addEventListener(_type: 'visibilitychange', listener: () => void) { listeners.add(listener) },
    removeEventListener(_type: 'visibilitychange', listener: () => void) { listeners.delete(listener) },
    change() { for (const listener of listeners) listener() },
  }
}

const buffer: AudioBufferLike = { duration: 0.2, length: 8, numberOfChannels: 1, sampleRate: 40 }

describe('audio mixer', () => {
  it('wires master, music, sfx, voice and ui through a limiter', () => {
    const ctx = createMockContext()
    const engine = createAudioEngine(ctx)
    const [master, duck, music, sfx, voice, ui] = ctx.gains
    expect(ctx.gains).toHaveLength(6)
    expect(ctx.compressors).toHaveLength(1)
    const limiter = ctx.compressors[0]
    expect(master.connections).toEqual([limiter])
    expect(limiter.connections).toEqual([ctx.destination])
    expect(duck.connections).toEqual([master])
    expect(music.connections).toEqual([duck])
    expect(sfx.connections).toEqual([master])
    expect(voice.connections).toEqual([master])
    expect(ui.connections).toEqual([master])
    expect(engine.input('sfx')).toBe(sfx)
    expect(limiter.threshold.value).toBe(-3)
    expect(limiter.knee.value).toBe(0)
    expect(limiter.ratio.value).toBe(12)
    expect(master.gain.value).toBe(MASTER_TRIM)
    expect(music.gain.value).toBe(1)
    expect(duck.gain.value).toBe(1)
    expect(engine.getSettings()).toEqual(defaultAudioSettings())
    expect(engine.registeredIds()).toEqual([])
  })

  it('clamps bus volume and mute, and the global mute restores', () => {
    const ctx = createMockContext()
    const engine = createAudioEngine(ctx)
    const [master, , music, sfx] = ctx.gains
    engine.setBusVolume('master', 4)
    expect(master.gain.value).toBe(MASTER_TRIM)
    engine.setBusVolume('master', Number.NaN)
    expect(engine.getSettings().master.volume).toBe(1)
    engine.setBusVolume('music', 0.25)
    expect(music.gain.value).toBe(0.25)
    engine.setBusVolume('master', 0.5)
    expect(master.gain.value).toBe(0.25)
    engine.setBusMuted('sfx', true)
    expect(sfx.gain.value).toBe(0)
    expect(engine.channelAudible('sfx')).toBe(false)
    engine.setGlobalMuted(true)
    expect(master.gain.value).toBe(0)
    engine.setGlobalMuted(false)
    expect(master.gain.value).toBe(0.25)
    engine.setBusMuted('sfx', false)
    expect(sfx.gain.value).toBe(1)
    engine.applySettings({ ...defaultAudioSettings(), voice: { volume: 0.5, muted: true } })
    expect(engine.getSettings().voice).toEqual({ volume: 0.5, muted: true })
    expect(ctx.gains[4].gain.value).toBe(0)
  })

  it('plays nothing until a cue is registered', () => {
    const ctx = createMockContext()
    let rendered = 0
    const engine = createAudioEngine(ctx, { renderSynth: () => { rendered += 1; return 'played' } })
    expect(engine.play('hit')).toBe(false)
    expect(ctx.sources).toHaveLength(0)
    expect(rendered).toBe(0)
    engine.loadBank([{ id: 'ghost', bus: 'voice', synth: 'ghost' }])
    expect(engine.play('ghost')).toBe(true)
    expect(rendered).toBe(1)
    engine.loadBank([{ id: 'shot', bus: 'sfx', buffer, duck: true }])
    expect(engine.play('shot')).toBe(true)
    expect(ctx.sources).toHaveLength(1)
    expect(ctx.sources[0].buffer).toBe(buffer)
    expect(ctx.sources[0].connections).toHaveLength(1)
    expect(ctx.sources[0].startTimes).toEqual([0])
    engine.setBusMuted('sfx', true)
    expect(engine.play('shot')).toBe(true)
    expect(ctx.sources).toHaveLength(1)
    engine.loadBank([], { replace: true })
    expect(engine.play('shot')).toBe(false)
    expect(engine.play('ghost')).toBe(false)
  })

  it('ducks music under a big hit and extends the hold', () => {
    const ctx = createMockContext()
    const engine = createAudioEngine(ctx)
    const duck = ctx.gains[1]
    engine.duck(0)
    const release = DUCK_ATTACK + DUCK_HOLD + DUCK_RELEASE
    expect(duck.gain.events).toContainEqual({ type: 'linear', value: DUCK_LEVEL, time: DUCK_ATTACK })
    expect(duck.gain.events).toContainEqual({ type: 'linear', value: 1, time: release })
    ctx.currentTime = 0.2
    engine.duck(0.2)
    const extended = 0.2 + release
    expect(duck.gain.events).toContainEqual({ type: 'linear', value: 1, time: extended })
    expect(extended).toBeGreaterThan(release)
  })

  it('routes package buffers to sfx and ui, and stops hanging voices', () => {
    const ctx = createMockContext()
    const engine = createAudioEngine(ctx)
    expect(engine.play('hit')).toBe(false)
    engine.loadBank([
      { id: 'sfx.hit', bus: 'sfx', buffer, duck: true },
      { id: 'sfx.select', bus: 'ui', buffer },
    ])
    expect(engine.play('sfx.hit', { playbackRate: 1.05, gain: 0.5 })).toBe(true)
    expect(engine.play('sfx.select')).toBe(true)
    expect(ctx.sources).toHaveLength(2)
    expect(ctx.sources[0].playbackRate?.value).toBe(1.05)
    const duck = ctx.gains[1]
    expect(duck.gain.events.some((event) => event.type === 'linear' && event.value === DUCK_LEVEL)).toBe(true)
    engine.stopAll('sfx')
    engine.stopAll('ui')
    expect(engine.startVoice('missing')).toBeNull()
  })

  it('unlocks on the first gesture, pauses while hidden, and resumes', () => {
    const ctx = createMockContext()
    const engine = createAudioEngine(ctx)
    const target = new EventTarget()
    const doc = visibility()
    const stop = bindAudioUnlock(engine, target, doc)
    target.dispatchEvent(new Event('pageshow'))
    target.dispatchEvent(new Event('focus'))
    expect(ctx.resumeCount).toBe(0)
    target.dispatchEvent(new Event('pointerdown'))
    expect(engine.unlocked).toBe(true)
    expect(ctx.resumeCount).toBe(1)
    doc.hidden = true
    doc.change()
    expect(engine.hidden).toBe(true)
    expect(ctx.suspendCount).toBe(1)
    engine.onContextState('interrupted')
    expect(ctx.resumeCount).toBe(1)
    doc.hidden = false
    doc.change()
    expect(engine.hidden).toBe(false)
    expect(ctx.resumeCount).toBe(2)
    stop()
    target.dispatchEvent(new Event('keydown'))
    expect(ctx.resumeCount).toBe(2)
  })

  it('resumes after an interruption once audio has run', () => {
    const ctx = createMockContext()
    const engine = createAudioEngine(ctx)
    engine.onContextState('interrupted')
    engine.onContextState('interrupted')
    expect(ctx.resumeCount).toBe(1)
    engine.onContextState('running')
    expect(engine.unlocked).toBe(true)
  })

  it('draws noise from an injectable RNG instead of Math.random', () => {
    const original = Math.random
    Math.random = () => { throw new Error('Math.random') }
    try {
      const a = createAudioEngine(createMockContext())
      const b = createAudioEngine(createMockContext())
      expect(a.random()).toBe(b.random())
      const seeded = mulberry32(AUDIO_RNG_SEED)
      const left = new Float32Array(4)
      const right = new Float32Array(4)
      fillNoise(left, seeded)
      fillNoise(right, mulberry32(AUDIO_RNG_SEED))
      expect(Array.from(left)).toEqual(Array.from(right))
      expect(left.some((sample) => sample !== 0)).toBe(true)
    } finally {
      Math.random = original
    }
  })
})
