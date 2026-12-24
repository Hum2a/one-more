/**
 * Mixer facade. Cue audio comes only from @hum2a/persona5-assets (via the
 * generated audio index). Missing files are silence — never a synth or a
 * third-party bank.
 */
import type { ThemeId } from './theme'
import {
  AUDIO_BUSES, CHANNEL_BUSES, audioSettingsEqual, cloneAudioSettings, defaultAudioSettings, normalizeAudioSettings,
  type AudioBus, type AudioBusSettings, type BusLevel, type ChannelBus,
} from './audioSettings'
import {
  bindAudioUnlock, createAudioEngine, mulberry32, AUDIO_RNG_SEED,
  type AudioCue, type AudioEngine, type AudioRng, type AudioVoice, type PlayOptions,
} from './mixer'
import { filledAudioSlots } from './p5Audio'
import { cueCooldownMs, cuesForEvents, type CueId } from './sfxCues'
import {
  MUSIC_BPM, crossfadeMs, layersForIntensity, musicIntensity, musicStateFromWorld, nextBeatAt,
  type MusicIntensity, type MusicLayer, type MusicState, type MusicWorld,
} from './music'

export type { AudioBus, AudioBusSettings, AudioCue, AudioRng, BusLevel, ChannelBus, PlayOptions }
export { AUDIO_BUSES, AUDIO_RNG_SEED, CHANNEL_BUSES, defaultAudioSettings }

let ctx: AudioContext | null = null
let engine: AudioEngine | null = null
let muted = false
let hidden = false
let audioTheme: ThemeId = 'persona-5'
let stored = defaultAudioSettings()
let rngOverride: AudioRng | null = null
let extraCues: AudioCue[] = []
let packageLoaded = false
let musicOn = false
let musicClockOrigin = 0
let currentMusicState: MusicState | null = null
let currentIntensity: MusicIntensity = 0
const musicVoices: AudioVoice[] = []
const lastCueAt = new Map<CueId, number>()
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

function busForSlot(slot: string): ChannelBus {
  if (slot.startsWith('music.')) return 'music'
  if (slot === 'sfx.select' || slot === 'sfx.switch') return 'ui'
  return 'sfx'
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

function themeRate(): number {
  if (audioTheme === 'persona-3') return 0.94
  if (audioTheme === 'persona-4') return 1.06
  return 1
}

function ensure(fromGesture: boolean): { ctx: AudioContext; engine: AudioEngine } | null {
  try {
    if (!ctx || !engine) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      const created = new AC()
      const mixer = createAudioEngine(created, { rng: rngOverride ?? mulberry32(AUDIO_RNG_SEED) })
      mixer.applySettings(stored)
      mixer.setGlobalMuted(muted)
      if (extraCues.length) mixer.loadBank(extraCues)
      created.addEventListener('statechange', () => { mixer.onContextState(String(created.state)) })
      ctx = created
      engine = mixer
      void hydratePackageBank()
    }
    if (hidden) engine.setHidden(true)
    else if (fromGesture) engine.unlock()
    else {
      engine.resumeIfUnlocked()
      void ctx.resume()
    }
    return { ctx, engine }
  } catch {
    return null
  }
}

async function hydratePackageBank() {
  if (packageLoaded || !ctx || !engine) return
  const slots = filledAudioSlots()
  if (!slots.length) {
    packageLoaded = true
    return
  }
  const decoded: AudioCue[] = []
  for (const { slot, url } of slots) {
    try {
      const res = await fetch(url)
      if (!res.ok) continue
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer())
      decoded.push({
        id: slot,
        bus: busForSlot(slot),
        buffer,
        loop: slot.startsWith('music.'),
        duck: SFX_ROUTE[slot.replace(/^sfx\./, '') as Sfx]?.duck,
      })
    } catch {
      /* missing or undecodable file → that cue stays silent */
    }
  }
  if (decoded.length) {
    extraCues = extraCues.filter((cue) => !decoded.some((item) => item.id === cue.id)).concat(decoded)
    engine.loadBank(decoded)
  }
  packageLoaded = true
  if (musicOn) applyMusicState(currentMusicState ?? 'title', currentIntensity, true)
}

export function setMuted(value: boolean) {
  muted = value
  engine?.setGlobalMuted(value)
}
export function setAudioTheme(theme: ThemeId) { audioTheme = theme }
export function isMuted() { return muted }

/** Play a registered package cue. Unknown ids and an empty bank do nothing. */
export function play(cueId: string, opts?: PlayOptions): boolean {
  const ready = ensure(true)
  if (!ready) return false
  return ready.engine.play(cueId, opts)
}

export function playSfx(kind: Sfx) {
  if (muted) return
  const slot = `sfx.${kind}`
  const rate = themeRate() * (0.98 + (engine?.random() ?? 0.5) * 0.04)
  if (!play(slot, { playbackRate: rate })) play(kind, { playbackRate: rate })
}

export function playEventCues(events: Parameters<typeof cuesForEvents>[0], nowMs = typeof performance !== 'undefined' ? performance.now() : 0) {
  if (muted) return
  const ready = ensure(true)
  const rng = () => ready?.engine.random() ?? 0.5
  for (const cue of cuesForEvents(events, rng)) {
    const last = lastCueAt.get(cue.id) ?? -Infinity
    if (nowMs - last < cueCooldownMs(cue.id)) continue
    lastCueAt.set(cue.id, nowMs)
    play(cue.id, { gain: cue.gain, playbackRate: cue.playbackRate * themeRate() })
  }
}

export function stopSfx() {
  engine?.stopAll('sfx')
  engine?.stopAll('ui')
  lastCueAt.clear()
}

/**
 * Register extra cues (tests). Package slots still come from the generated
 * index; this cannot invent files.
 */
export function loadBank(cues: readonly AudioCue[], options?: { replace?: boolean }) {
  const incoming = cues.filter((cue) => cue.buffer != null)
  if (options?.replace) extraCues = [...incoming]
  else {
    const ids = new Set(incoming.map((cue) => cue.id))
    extraCues = extraCues.filter((cue) => !ids.has(cue.id)).concat(incoming)
  }
  const ready = ensure(false)
  if (!ready) return
  ready.engine.loadBank(extraCues, { replace: true })
}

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

function fadeOutMusic(fadeSec: number) {
  const at = ctx?.currentTime ?? 0
  for (const voice of musicVoices) {
    voice.fadeTo(0, fadeSec, at)
    voice.stop(at + fadeSec + 0.02)
  }
  musicVoices.length = 0
}

function startMusicLayers(state: MusicState, intensity: MusicIntensity, fadeSec: number) {
  const ready = ensure(false)
  if (!ready || !musicOn || muted) return
  const wanted = layersForIntensity(intensity).map((layer: MusicLayer) => `music.${state}.${layer}`)
  const at = ready.ctx.currentTime
  let started = 0
  for (const id of wanted) {
    const voice = ready.engine.startVoice(id, { loop: true, gain: 0, when: at })
    if (!voice) continue
    voice.fadeTo(1, fadeSec, at)
    musicVoices.push(voice)
    started += 1
  }
  if (!started) {
    const full = ready.engine.startVoice(`music.${state}`, { loop: true, gain: 0, when: at })
    if (full) {
      full.fadeTo(1, fadeSec, at)
      musicVoices.push(full)
    }
  }
}

function applyMusicState(state: MusicState, intensity: MusicIntensity, force = false) {
  if (!force && currentMusicState === state && currentIntensity === intensity) return
  const fadeSec = crossfadeMs(MUSIC_BPM) / 1000
  fadeOutMusic(currentMusicState ? fadeSec : 0.01)
  currentMusicState = state
  currentIntensity = intensity
  startMusicLayers(state, intensity, fadeSec)
}

/** Music is off until the player enables it. Package tracks only. */
export function startMusic() {
  musicOn = true
  ensure(false)
  if (!musicClockOrigin) musicClockOrigin = typeof performance !== 'undefined' ? performance.now() : 0
  applyMusicState(currentMusicState ?? 'title', currentIntensity, true)
}

export function stopMusic() {
  musicOn = false
  fadeOutMusic(0.12)
}

export function syncMusic(world: MusicWorld, nowMs = typeof performance !== 'undefined' ? performance.now() : 0) {
  const next = musicStateFromWorld(world)
  const intensity = musicIntensity(world.battle)
  if (!musicOn) {
    currentMusicState = next
    currentIntensity = intensity
    return
  }
  if (currentMusicState === next && currentIntensity === intensity) return
  const at = nextBeatAt(nowMs, MUSIC_BPM, musicClockOrigin)
  const delay = Math.max(0, at - nowMs)
  window.setTimeout(() => applyMusicState(next, intensity), delay)
}

/** Injectable RNG helper kept for mixer tests. Not used as a sound source. */
export function fillNoise(data: Float32Array, rng: AudioRng) {
  for (let i = 0; i < data.length; i++) data[i] = (rng() * 2 - 1) * (1 - i / data.length)
}
