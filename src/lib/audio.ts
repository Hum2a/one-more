// Synthesized cues plus a mixer. No audio files are loaded here.
// Package audio, when it exists, arrives as an AudioBuffer from
// @hum2a/persona5-assets via loadBank. An empty bank plays nothing.
// Settings screen (#65) drives buses through setBusVolume / setBusMuted.
import type { ThemeId } from './theme'
import {
  AUDIO_BUSES, CHANNEL_BUSES, audioSettingsEqual, cloneAudioSettings, defaultAudioSettings, normalizeAudioSettings,
  type AudioBus, type AudioBusSettings, type BusLevel, type ChannelBus,
} from './audioSettings'
import {
  bindAudioUnlock, createAudioEngine, mulberry32, AUDIO_RNG_SEED,
  type AudioCue, type AudioEngine, type AudioRng, type PlayOptions, type RenderResult,
} from './mixer'

export type { AudioBus, AudioBusSettings, AudioCue, AudioRng, BusLevel, ChannelBus, PlayOptions }
export { AUDIO_BUSES, AUDIO_RNG_SEED, CHANNEL_BUSES, defaultAudioSettings }

let ctx: AudioContext | null = null
let engine: AudioEngine | null = null
let muted = false
let hidden = false
let musicTimer: number | null = null
let musicStep = 0
let audioTheme: ThemeId = 'persona-5'
let stored = defaultAudioSettings()
let rngOverride: AudioRng | null = null
let extraCues: AudioCue[] = []
const listeners = new Set<(settings: AudioBusSettings) => void>()

export type Sfx = 'select' | 'hit' | 'weak' | 'crit' | 'heal' | 'buff' | 'all-out' | 'down' | 'miss' | 'win' | 'lose' | 'summon' | 'gun' | 'instant' | 'escape' | 'switch'

const SFX_ROUTE: Record<Sfx, { bus: ChannelBus; duck?: boolean }> = {
  select: { bus: 'ui' },
  switch: { bus: 'ui' },
  hit: { bus: 'sfx', duck: true },
  weak: { bus: 'sfx', duck: true },
  crit: { bus: 'sfx', duck: true },
  heal: { bus: 'sfx' },
  buff: { bus: 'sfx' },
  'all-out': { bus: 'sfx', duck: true },
  down: { bus: 'sfx', duck: true },
  miss: { bus: 'sfx' },
  win: { bus: 'sfx' },
  lose: { bus: 'sfx' },
  summon: { bus: 'sfx' },
  gun: { bus: 'sfx', duck: true },
  instant: { bus: 'sfx', duck: true },
  escape: { bus: 'sfx' },
}

const SFX_IDS = Object.keys(SFX_ROUTE) as Sfx[]

/** Built-in synthesised cues. Registered when the context is created. */
export const BUILTIN_CUES: AudioCue[] = SFX_IDS.map((id) => ({
  id,
  bus: SFX_ROUTE[id].bus,
  synth: id,
  duck: SFX_ROUTE[id].duck,
}))

function isSfx(id: string): id is Sfx {
  return Object.prototype.hasOwnProperty.call(SFX_ROUTE, id)
}

function emit() {
  const snapshot = getAudioSettings()
  for (const listener of listeners) listener(snapshot)
}

export function subscribeAudioSettings(listener: (settings: AudioBusSettings) => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function getAudioSettings(): AudioBusSettings {
  return engine ? engine.getSettings() : cloneAudioSettings(stored)
}

export function applyAudioSettings(value: AudioBusSettings) {
  const normalized = normalizeAudioSettings(value)
  const changed = !audioSettingsEqual(stored, normalized)
  stored = normalized
  engine?.applySettings(normalized)
  if (changed) emit()
}

export function setBusVolume(bus: AudioBus, volume: number) {
  const before = getAudioSettings()
  const ready = ensure(false)
  if (!ready) stored = normalizeAudioSettings({ ...stored, [bus]: { ...stored[bus], volume } })
  else {
    ready.engine.setBusVolume(bus, volume)
    stored = ready.engine.getSettings()
  }
  if (!audioSettingsEqual(before, getAudioSettings())) emit()
}

export function setBusMuted(bus: AudioBus, mutedBus: boolean) {
  const before = getAudioSettings()
  const ready = ensure(false)
  if (!ready) stored = normalizeAudioSettings({ ...stored, [bus]: { ...stored[bus], muted: mutedBus } })
  else {
    ready.engine.setBusMuted(bus, mutedBus)
    stored = ready.engine.getSettings()
  }
  if (!audioSettingsEqual(before, getAudioSettings())) emit()
}

export function setAudioRng(rng: AudioRng) {
  rngOverride = rng
  engine?.setRng(rng)
}

function renderSynth(cue: AudioCue): RenderResult {
  if (!cue.synth || !isSfx(cue.synth) || !engine) return 'missing'
  if (!engine.channelAudible(cue.bus)) return 'silent'
  renderKind(cue.synth, cue.bus)
  return 'played'
}

function ensure(fromGesture: boolean): { ctx: AudioContext; engine: AudioEngine } | null {
  try {
    if (!ctx || !engine) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      const created = new AC()
      const mixer = createAudioEngine(created, { rng: rngOverride ?? mulberry32(AUDIO_RNG_SEED), renderSynth })
      mixer.applySettings(stored)
      mixer.setGlobalMuted(muted)
      mixer.loadBank(BUILTIN_CUES, { replace: true })
      if (extraCues.length) mixer.loadBank(extraCues)
      created.addEventListener('statechange', () => { mixer.onContextState(String(created.state)) })
      ctx = created
      engine = mixer
    }
    if (hidden) engine.setHidden(true)
    else if (fromGesture) engine.unlock()
    else {
      // Same eager resume as the previous single-context code. Autoplay
      // policy still holds it until a gesture; the gesture path sets unlocked.
      engine.resumeIfUnlocked()
      void ctx.resume()
    }
    return { ctx, engine }
  } catch {
    return null
  }
}

export function setMuted(value: boolean) {
  muted = value
  engine?.setGlobalMuted(value)
}
export function setAudioTheme(theme: ThemeId) { audioTheme = theme }
export function isMuted() { return muted }

function tone(freq: number, dur: number, type: OscillatorType, bus: ChannelBus, gain = 0.18, slideTo?: number, delay = 0) {
  const ready = ensure(false)
  if (!ready || !ready.engine.channelAudible(bus)) return
  const { ctx: ac, engine: mixer } = ready
  const pitch = audioTheme === 'persona-3' ? 0.84 : audioTheme === 'persona-4' ? 1.19 : 1
  const voicedType: OscillatorType = audioTheme === 'persona-3' && (type === 'square' || type === 'sawtooth') ? 'sine' : audioTheme === 'persona-4' && type === 'triangle' ? 'square' : type
  const t = ac.currentTime + delay
  const osc = ac.createOscillator()
  const g = ac.createGain()
  osc.type = voicedType
  osc.frequency.setValueAtTime(freq * pitch, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo * pitch), t + dur)
  g.gain.setValueAtTime(gain * (audioTheme === 'persona-3' ? 0.78 : 1), t)
  g.gain.exponentialRampToValueAtTime(0.001, t + dur)
  osc.connect(g).connect(mixer.input(bus) as unknown as AudioNode)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

/** Noise burst. Samples come from the injectable RNG, not Math.random. */
export function fillNoise(data: Float32Array, rng: AudioRng) {
  for (let i = 0; i < data.length; i++) data[i] = (rng() * 2 - 1) * (1 - i / data.length)
}

function noise(dur: number, gain: number, delay: number, freq: number, bus: ChannelBus) {
  const ready = ensure(false)
  if (!ready || !ready.engine.channelAudible(bus)) return
  const { ctx: ac, engine: mixer } = ready
  const t = ac.currentTime + delay
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate)
  const data = buffer.getChannelData(0)
  fillNoise(data, () => mixer.random())
  const src = ac.createBufferSource()
  src.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  const g = ac.createGain()
  g.gain.value = gain
  src.connect(filter).connect(g).connect(mixer.input(bus) as unknown as AudioNode)
  src.start(t)
}

function renderKind(kind: Sfx, bus: ChannelBus) {
  switch (kind) {
    case 'select': tone(880, 0.07, 'square', bus, 0.06); break
    case 'hit': noise(0.12, 0.16, 0, 900, bus); tone(160, 0.12, 'triangle', bus, 0.14, 70); break
    case 'weak': tone(523, 0.12, 'square', bus, 0.1); tone(784, 0.16, 'square', bus, 0.1, undefined, 0.07); noise(0.15, 0.1, 0, 2400, bus); break
    case 'crit': tone(1046, 0.2, 'sawtooth', bus, 0.12, 1568); noise(0.2, 0.16, 0, 3000, bus); break
    case 'heal': tone(659, 0.25, 'sine', bus, 0.1); tone(988, 0.3, 'sine', bus, 0.08, undefined, 0.1); break
    case 'buff': tone(440, 0.15, 'triangle', bus, 0.1, 660); break
    case 'all-out': noise(0.5, 0.2, 0, 1200, bus); tone(98, 0.5, 'sawtooth', bus, 0.16, 49); tone(784, 0.3, 'square', bus, 0.08, undefined, 0.15); break
    case 'down': tone(392, 0.25, 'triangle', bus, 0.12, 196); break
    case 'miss': noise(0.15, 0.05, 0, 3200, bus); break
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', bus, 0.08, undefined, i * 0.12)); break
    case 'summon': tone(196, 0.35, 'sawtooth', bus, 0.1, 392); tone(587, 0.3, 'square', bus, 0.07, undefined, 0.12); noise(0.3, 0.06, 0, 1400, bus); break
    case 'gun': noise(0.09, 0.22, 0, 2600, bus); tone(120, 0.08, 'square', bus, 0.1, 60); break
    case 'instant': tone(1568, 0.4, 'sine', bus, 0.12, 2093); tone(784, 0.5, 'triangle', bus, 0.1, 392, 0.08); break
    case 'escape': tone(660, 0.18, 'triangle', bus, 0.09, 990); noise(0.25, 0.05, 0.05, 2000, bus); break
    case 'switch': tone(440, 0.12, 'square', bus, 0.08, 880); tone(880, 0.16, 'square', bus, 0.07, undefined, 0.09); break
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', bus, 0.1, undefined, i * 0.18)); break
  }
}

/**
 * Play a registered cue. Unknown ids and an empty bank do nothing.
 * Built-in ids match `playSfx` and are registered with the context.
 */
export function play(cueId: string, opts?: PlayOptions): boolean {
  const ready = ensure(true)
  if (!ready) return false
  return ready.engine.play(cueId, opts)
}

export function playSfx(kind: Sfx) {
  if (muted) return
  play(kind)
}

/**
 * Register cues. Buffers must already be decoded (future package audio).
 * `replace` drops previously loaded extra cues, then the built-in synth bank
 * is registered again. Built-in ids cannot be overridden.
 */
export function loadBank(cues: readonly AudioCue[], options?: { replace?: boolean }) {
  const incoming = cues.filter((cue) => !isSfx(cue.id) && (cue.buffer != null || (cue.synth != null && cue.synth.length > 0)))
  if (options?.replace) extraCues = [...incoming]
  else {
    const ids = new Set(incoming.map((cue) => cue.id))
    extraCues = extraCues.filter((cue) => !ids.has(cue.id)).concat(incoming)
  }
  const ready = ensure(false)
  if (!ready) return
  ready.engine.loadBank(BUILTIN_CUES, { replace: true })
  if (extraCues.length) ready.engine.loadBank(extraCues)
}

/** Unlock on the first gesture, pause while hidden, resume when the tab returns. */
export function installAudioUnlock(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  const onGesture = () => { ensure(true) }
  const target: EventTarget = window
  const doc = document
  const capture = { capture: true }
  for (const type of ['pointerdown', 'keydown', 'touchend'] as const) target.addEventListener(type, onGesture, capture)
  const onVis = () => {
    hidden = doc.hidden
    engine?.setHidden(hidden)
  }
  doc.addEventListener('visibilitychange', onVis)
  const onReturn = () => { if (!doc.hidden) engine?.resumeIfUnlocked() }
  target.addEventListener('pageshow', onReturn)
  target.addEventListener('focus', onReturn)
  if (doc.hidden) hidden = true
  return () => {
    for (const type of ['pointerdown', 'keydown', 'touchend'] as const) target.removeEventListener(type, onGesture, capture)
    doc.removeEventListener('visibilitychange', onVis)
    target.removeEventListener('pageshow', onReturn)
    target.removeEventListener('focus', onReturn)
  }
}

export { bindAudioUnlock }

// Original battle groove: minor-key bass + hats + sparse stabs, looped by step.
const GROOVES: Record<ThemeId, { bpm: number; bass: number[]; stab: number[]; bassType: OscillatorType; stabType: OscillatorType }> = {
  'persona-5': { bpm: 132, bass: [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 73.4, 0, 82.4, 0], stab: [220, 0, 0, 261.6, 0, 0, 329.6, 0, 196, 0, 0, 246.9, 0, 0, 0, 0], bassType: 'sawtooth', stabType: 'square' },
  'persona-3': { bpm: 104, bass: [55, 0, 0, 82.4, 0, 0, 65.4, 0, 49, 0, 0, 73.4, 0, 0, 61.7, 0], stab: [220, 0, 261.6, 0, 329.6, 0, 0, 246.9, 196, 0, 246.9, 0, 293.7, 0, 0, 0], bassType: 'sine', stabType: 'triangle' },
  'persona-4': { bpm: 148, bass: [65.4, 0, 130.8, 0, 73.4, 0, 146.8, 0, 87.3, 0, 174.6, 0, 98, 0, 196, 0], stab: [261.6, 0, 329.6, 0, 392, 0, 329.6, 0, 293.7, 0, 370, 0, 440, 0, 370, 0], bassType: 'triangle', stabType: 'square' },
}

export function startMusic() {
  if (musicTimer !== null) return
  ensure(false)
  const groove = GROOVES[audioTheme]
  const stepMs = 60000 / groove.bpm / 2 // eighth notes
  musicTimer = window.setInterval(() => {
    if (muted || document.hidden) return
    const ready = ensure(false)
    if (!ready || !ready.engine.channelAudible('music')) return
    const i = musicStep % 16
    if (groove.bass[i]) tone(groove.bass[i], 0.22, groove.bassType, 'music', 0.07)
    if (groove.stab[i]) tone(groove.stab[i], 0.14, groove.stabType, 'music', 0.035)
    if (i % 2 === 1) noise(0.04, 0.025, 0, 7000, 'music')
    if (i % 8 === 4) noise(0.1, 0.06, 0, 1800, 'music')
    musicStep++
  }, stepMs)
}

export function stopMusic() {
  if (musicTimer !== null) { window.clearInterval(musicTimer); musicTimer = null }
}
