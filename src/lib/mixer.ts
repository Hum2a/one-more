/**
 * Web Audio mixer: master, music, sfx, voice and ui.
 * The bank starts empty. `play` is silent until `loadBank` registers a cue.
 * This module does not fetch or decode files.
 */
import {
  AUDIO_BUSES, cloneAudioSettings, clampVolume, defaultAudioSettings, isAudioBus, isChannelBus,
  type AudioBus, type AudioBusSettings, type ChannelBus,
} from './audioSettings'

/** Unity on the master slider. Matches the previous single-gain loudness. */
export const MASTER_TRIM = 0.5
/** Music gain while a big hit is playing. */
export const DUCK_LEVEL = 0.4
export const DUCK_ATTACK = 0.02
export const DUCK_HOLD = 0.35
export const DUCK_RELEASE = 0.45
/** Fixed seed so noise bursts do not call Math.random. */
export const AUDIO_RNG_SEED = 0xC0FFEE

export type AudioRng = () => number
export type RenderResult = 'missing' | 'silent' | 'played'

export interface AudioParamLike {
  value: number
  setValueAtTime(value: number, time: number): void
  linearRampToValueAtTime(value: number, time: number): void
  cancelScheduledValues(time: number): void
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike): AudioNodeLike
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike
}

export interface DynamicsCompressorLike extends AudioNodeLike {
  threshold: { value: number }
  knee: { value: number }
  ratio: { value: number }
  attack: { value: number }
  release: { value: number }
}

export interface AudioBufferLike {
  readonly duration: number
  readonly length: number
  readonly numberOfChannels: number
  readonly sampleRate: number
}

export interface BufferSourceLike extends AudioNodeLike {
  buffer: AudioBufferLike | null
  loop: boolean
  playbackRate?: { value: number }
  start(when?: number): void
  stop?(when?: number): void
}

export interface AudioContextLike {
  currentTime: number
  destination: AudioNodeLike
  state: string
  createGain(): GainNodeLike
  createDynamicsCompressor(): DynamicsCompressorLike
  createBufferSource(): BufferSourceLike
  resume(): Promise<void> | void
  suspend(): Promise<void> | void
}

export interface AudioCue {
  id: string
  bus: ChannelBus
  duck?: boolean
  loop?: boolean
  /** Already-decoded buffer. The mixer never fetches one. */
  buffer?: AudioBufferLike
  /** Host-rendered cue id (the built-in synth). Ignored when `buffer` is set. */
  synth?: string
}

export interface PlayOptions {
  gain?: number
  when?: number
  playbackRate?: number
  loop?: boolean
}

export interface AudioVoice {
  readonly bus: ChannelBus
  fadeTo(value: number, duration: number, at?: number): void
  stop(when?: number): void
}

export interface VisibilityHost {
  hidden: boolean
  addEventListener(type: 'visibilitychange', listener: () => void): void
  removeEventListener(type: 'visibilitychange', listener: () => void): void
}

export interface AudioEngine {
  readonly context: AudioContextLike
  /** Limiter after the master bus. Quiet synths stay under its threshold. */
  readonly limiter: DynamicsCompressorLike
  unlocked: boolean
  hidden: boolean
  globalMuted: boolean
  input(bus: ChannelBus): GainNodeLike
  getSettings(): AudioBusSettings
  setBusVolume(bus: AudioBus, volume: number): void
  setBusMuted(bus: AudioBus, muted: boolean): void
  applySettings(settings: AudioBusSettings): void
  setGlobalMuted(muted: boolean): void
  setHidden(hidden: boolean): void
  /** First user gesture. Later visibility changes may resume. */
  unlock(): void
  /** Resume if a gesture has already unlocked audio and the page is visible. */
  resumeIfUnlocked(): void
  /** Safari sets the context to `interrupted` during a phone call or alarm. */
  onContextState(state: string): void
  duck(at?: number): void
  channelAudible(bus: ChannelBus): boolean
  loadBank(cues: readonly AudioCue[], options?: { replace?: boolean }): void
  registeredIds(): string[]
  play(cueId: string, opts?: PlayOptions): boolean
  /** Looping or one-shot buffer voice with a fadeable gain. Null when the cue has no buffer. */
  startVoice(cueId: string, opts?: PlayOptions): AudioVoice | null
  /** Stop buffer voices. Pass a bus to limit the stop to that channel. */
  stopAll(bus?: ChannelBus): void
  random(): number
  setRng(rng: AudioRng): void
}

export interface EngineOptions {
  rng?: AudioRng
  renderSynth?: (cue: AudioCue) => RenderResult
}

export function mulberry32(seed: number): AudioRng {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function writeGain(param: AudioParamLike, value: number, time: number) {
  param.cancelScheduledValues(time)
  param.setValueAtTime(value, time)
  param.value = value
}

function busGain(settings: AudioBusSettings, bus: AudioBus, globalMuted: boolean): number {
  const level = settings[bus]
  if (level.muted || level.volume <= 0) return 0
  if (bus === 'master') return globalMuted ? 0 : level.volume * MASTER_TRIM
  return level.volume
}

/**
 * Build the graph: channels -> master -> limiter -> destination.
 * Music sits behind a duck gain. The cue map starts empty.
 */
export function createAudioEngine(context: AudioContextLike, options: EngineOptions = {}): AudioEngine {
  let rng = options.rng ?? mulberry32(AUDIO_RNG_SEED)
  let settings = defaultAudioSettings()
  let globalMuted = false
  let hidden = false
  let unlocked = false
  let interruptionResume = false
  const cues = new Map<string, AudioCue>()
  const voices: { source: BufferSourceLike; bus: ChannelBus; gain: GainNodeLike }[] = []

  const master = context.createGain()
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -3
  limiter.knee.value = 0
  limiter.ratio.value = 12
  limiter.attack.value = 0.003
  limiter.release.value = 0.1
  master.connect(limiter)
  limiter.connect(context.destination)

  const duck = context.createGain()
  duck.gain.value = 1
  duck.connect(master)

  const channels = {
    music: context.createGain(),
    sfx: context.createGain(),
    voice: context.createGain(),
    ui: context.createGain(),
  }
  channels.music.connect(duck)
  channels.sfx.connect(master)
  channels.voice.connect(master)
  channels.ui.connect(master)

  const gains: Record<AudioBus, GainNodeLike> = { master, ...channels }

  function applyGains() {
    const time = context.currentTime
    for (const bus of AUDIO_BUSES) writeGain(gains[bus].gain, busGain(settings, bus, globalMuted), time)
  }

  function requestResume() {
    if (hidden) return
    void Promise.resolve(context.resume())
  }

  function channelAudible(bus: ChannelBus): boolean {
    if (hidden || globalMuted) return false
    if (settings.master.muted || settings.master.volume <= 0) return false
    if (settings[bus].muted || settings[bus].volume <= 0) return false
    return true
  }

  applyGains()

  const engine: AudioEngine = {
    context,
    limiter,
    get unlocked() { return unlocked },
    set unlocked(value: boolean) { unlocked = value },
    get hidden() { return hidden },
    set hidden(value: boolean) { engine.setHidden(value) },
    get globalMuted() { return globalMuted },
    set globalMuted(value: boolean) { engine.setGlobalMuted(value) },
    input(bus) { return channels[bus] },
    getSettings() { return cloneAudioSettings(settings) },
    setBusVolume(bus, volume) {
      if (!isAudioBus(bus)) return
      const next = clampVolume(volume, settings[bus].volume)
      if (next === settings[bus].volume) return
      settings = { ...settings, [bus]: { ...settings[bus], volume: next } }
      applyGains()
    },
    setBusMuted(bus, muted) {
      if (!isAudioBus(bus)) return
      if (settings[bus].muted === muted) return
      settings = { ...settings, [bus]: { ...settings[bus], muted } }
      applyGains()
    },
    applySettings(next) {
      settings = cloneAudioSettings(normalizeIncoming(next))
      applyGains()
    },
    setGlobalMuted(muted) {
      globalMuted = muted
      applyGains()
    },
    setHidden(value) {
      hidden = value
      if (value) void Promise.resolve(context.suspend())
      else if (unlocked) requestResume()
    },
    unlock() {
      unlocked = true
      interruptionResume = false
      if (!hidden) requestResume()
    },
    resumeIfUnlocked() {
      if (unlocked && !hidden) requestResume()
    },
    onContextState(state) {
      if (state === 'running') {
        unlocked = true
        interruptionResume = false
      }
      // One attempt per interruption. A failed resume must not schedule another.
      if (state === 'interrupted' && !hidden && !interruptionResume) {
        interruptionResume = true
        requestResume()
      }
    },
    duck(at = context.currentTime) {
      const param = duck.gain
      const floorAt = at + DUCK_ATTACK
      const holdUntil = floorAt + DUCK_HOLD
      const releaseAt = holdUntil + DUCK_RELEASE
      param.cancelScheduledValues(at)
      param.setValueAtTime(param.value, at)
      param.linearRampToValueAtTime(DUCK_LEVEL, floorAt)
      param.linearRampToValueAtTime(DUCK_LEVEL, holdUntil)
      param.linearRampToValueAtTime(1, releaseAt)
    },
    channelAudible,
    loadBank(list, opts) {
      if (opts?.replace) cues.clear()
      for (const cue of list) {
        if (!cue || typeof cue.id !== 'string' || cue.id.length === 0) continue
        if (!isChannelBus(cue.bus)) continue
        if (!cue.buffer && !cue.synth) continue
        cues.set(cue.id, cue)
      }
    },
    registeredIds() { return [...cues.keys()] },
    play(cueId, opts) {
      const cue = cues.get(cueId)
      if (!cue) return false
      if (cue.buffer) {
        if (!channelAudible(cue.bus)) return true
        return engine.startVoice(cueId, opts) != null
      }
      if (!cue.synth || !options.renderSynth) return false
      const canHear = channelAudible(cue.bus)
      const result = options.renderSynth(cue)
      if (result === 'missing') return false
      if (result === 'played' && cue.duck && canHear) engine.duck()
      return true
    },
    startVoice(cueId, opts) {
      const cue = cues.get(cueId)
      if (!cue?.buffer) return null
      const source = context.createBufferSource()
      source.buffer = cue.buffer
      source.loop = opts?.loop ?? cue.loop === true
      if (source.playbackRate && opts?.playbackRate != null && Number.isFinite(opts.playbackRate) && opts.playbackRate > 0) {
        source.playbackRate.value = opts.playbackRate
      }
      const when = opts?.when ?? context.currentTime
      const voiceGain = context.createGain()
      voiceGain.gain.value = opts?.gain != null ? clampVolume(opts.gain, 1) : 1
      source.connect(voiceGain)
      voiceGain.connect(channels[cue.bus])
      source.start(when)
      voices.push({ source, bus: cue.bus, gain: voiceGain })
      if (cue.duck) engine.duck(when)
      return {
        bus: cue.bus,
        fadeTo(value, duration, at = context.currentTime) {
          const param = voiceGain.gain
          param.cancelScheduledValues(at)
          param.setValueAtTime(param.value, at)
          param.linearRampToValueAtTime(clampVolume(value, param.value), at + Math.max(0, duration))
        },
        stop(at = context.currentTime) {
          try { source.stop?.(at) } catch { /* already stopped */ }
        },
      }
    },
    stopAll(bus) {
      const keep: typeof voices = []
      for (const voice of voices) {
        if (bus && voice.bus !== bus) {
          keep.push(voice)
          continue
        }
        try { voice.source.stop?.() } catch { /* already stopped */ }
      }
      voices.length = 0
      voices.push(...keep)
    },
    random() { return rng() },
    setRng(next) { rng = next },
  }

  return engine
}

function normalizeIncoming(value: AudioBusSettings): AudioBusSettings {
  const next = defaultAudioSettings()
  for (const bus of AUDIO_BUSES) {
    const level = value[bus]
    next[bus] = level
      ? { volume: clampVolume(level.volume, 1), muted: level.muted === true }
      : next[bus]
  }
  return next
}

const GESTURES = ['pointerdown', 'keydown', 'touchend'] as const

/** Resume on the first gesture, suspend while the tab is hidden, resume when it returns. */
export function bindAudioUnlock(engine: AudioEngine, target: EventTarget, visibility: VisibilityHost): () => void {
  const onGesture = () => { engine.unlock() }
  const capture = { capture: true }
  for (const type of GESTURES) target.addEventListener(type, onGesture, capture)
  const onVisible = () => { engine.setHidden(visibility.hidden) }
  visibility.addEventListener('visibilitychange', onVisible)
  const onReturn = () => { if (!visibility.hidden) engine.resumeIfUnlocked() }
  target.addEventListener('pageshow', onReturn)
  target.addEventListener('focus', onReturn)
  return () => {
    for (const type of GESTURES) target.removeEventListener(type, onGesture, capture)
    visibility.removeEventListener('visibilitychange', onVisible)
    target.removeEventListener('pageshow', onReturn)
    target.removeEventListener('focus', onReturn)
  }
}
