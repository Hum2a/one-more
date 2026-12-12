// All audio is synthesized live with WebAudio — no audio files, nothing sampled.
import type { ThemeId } from './theme'
let ctx: AudioContext | null = null
let master: GainNode | null = null
let muted = false
let musicTimer: number | null = null
let musicStep = 0
let audioTheme: ThemeId = 'persona-5'

function ensure(): AudioContext | null {
  try {
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return null
      ctx = new AC()
      master = ctx.createGain()
      master.gain.value = 0.5
      master.connect(ctx.destination)
    }
    if (ctx.state === 'suspended') void ctx.resume()
    return ctx
  } catch {
    return null
  }
}

export function setMuted(value: boolean) { muted = value }
export function setAudioTheme(theme: ThemeId) { audioTheme = theme }
export function isMuted() { return muted }

function tone(freq: number, dur: number, type: OscillatorType, gain = 0.18, slideTo?: number, delay = 0) {
  const ac = ensure()
  if (!ac || !master || muted) return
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
  osc.connect(g).connect(master)
  osc.start(t)
  osc.stop(t + dur + 0.02)
}

function noise(dur: number, gain = 0.12, delay = 0, freq = 1800) {
  const ac = ensure()
  if (!ac || !master || muted) return
  const t = ac.currentTime + delay
  const buffer = ac.createBuffer(1, Math.max(1, ac.sampleRate * dur), ac.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length)
  const src = ac.createBufferSource()
  src.buffer = buffer
  const filter = ac.createBiquadFilter()
  filter.type = 'bandpass'
  filter.frequency.value = freq
  const g = ac.createGain()
  g.gain.value = gain
  src.connect(filter).connect(g).connect(master)
  src.start(t)
}

export type Sfx = 'select' | 'hit' | 'weak' | 'crit' | 'heal' | 'buff' | 'all-out' | 'down' | 'miss' | 'win' | 'lose' | 'summon' | 'gun' | 'instant' | 'escape' | 'switch'

export function playSfx(kind: Sfx) {
  if (muted) return
  switch (kind) {
    case 'select': tone(880, 0.07, 'square', 0.06); break
    case 'hit': noise(0.12, 0.16, 0, 900); tone(160, 0.12, 'triangle', 0.14, 70); break
    case 'weak': tone(523, 0.12, 'square', 0.1); tone(784, 0.16, 'square', 0.1, undefined, 0.07); noise(0.15, 0.1, 0, 2400); break
    case 'crit': tone(1046, 0.2, 'sawtooth', 0.12, 1568); noise(0.2, 0.16, 0, 3000); break
    case 'heal': tone(659, 0.25, 'sine', 0.1); tone(988, 0.3, 'sine', 0.08, undefined, 0.1); break
    case 'buff': tone(440, 0.15, 'triangle', 0.1, 660); break
    case 'all-out': noise(0.5, 0.2, 0, 1200); tone(98, 0.5, 'sawtooth', 0.16, 49); tone(784, 0.3, 'square', 0.08, undefined, 0.15); break
    case 'down': tone(392, 0.25, 'triangle', 0.12, 196); break
    case 'miss': noise(0.15, 0.05, 0, 3200); break
    case 'win': [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', 0.08, undefined, i * 0.12)); break
    case 'summon': tone(196, 0.35, 'sawtooth', 0.1, 392); tone(587, 0.3, 'square', 0.07, undefined, 0.12); noise(0.3, 0.06, 0, 1400); break
    case 'gun': noise(0.09, 0.22, 0, 2600); tone(120, 0.08, 'square', 0.1, 60); break
    case 'instant': tone(1568, 0.4, 'sine', 0.12, 2093); tone(784, 0.5, 'triangle', 0.1, 392, 0.08); break
    case 'escape': tone(660, 0.18, 'triangle', 0.09, 990); noise(0.25, 0.05, 0.05, 2000); break
    case 'switch': tone(440, 0.12, 'square', 0.08, 880); tone(880, 0.16, 'square', 0.07, undefined, 0.09); break
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, undefined, i * 0.18)); break
  }
}

// Original battle groove: minor-key bass + hats + sparse stabs, looped by step.
const GROOVES: Record<ThemeId, { bpm: number; bass: number[]; stab: number[]; bassType: OscillatorType; stabType: OscillatorType }> = {
  'persona-5': { bpm: 132, bass: [55, 0, 55, 0, 65.4, 0, 55, 0, 49, 0, 49, 0, 73.4, 0, 82.4, 0], stab: [220, 0, 0, 261.6, 0, 0, 329.6, 0, 196, 0, 0, 246.9, 0, 0, 0, 0], bassType: 'sawtooth', stabType: 'square' },
  'persona-3': { bpm: 104, bass: [55, 0, 0, 82.4, 0, 0, 65.4, 0, 49, 0, 0, 73.4, 0, 0, 61.7, 0], stab: [220, 0, 261.6, 0, 329.6, 0, 0, 246.9, 196, 0, 246.9, 0, 293.7, 0, 0, 0], bassType: 'sine', stabType: 'triangle' },
  'persona-4': { bpm: 148, bass: [65.4, 0, 130.8, 0, 73.4, 0, 146.8, 0, 87.3, 0, 174.6, 0, 98, 0, 196, 0], stab: [261.6, 0, 329.6, 0, 392, 0, 329.6, 0, 293.7, 0, 370, 0, 440, 0, 370, 0], bassType: 'triangle', stabType: 'square' },
}

export function startMusic() {
  if (musicTimer !== null) return
  ensure()
  const groove = GROOVES[audioTheme]
  const stepMs = 60000 / groove.bpm / 2 // eighth notes
  musicTimer = window.setInterval(() => {
    if (muted || document.hidden) return
    const i = musicStep % 16
    if (groove.bass[i]) tone(groove.bass[i], 0.22, groove.bassType, 0.07)
    if (groove.stab[i]) tone(groove.stab[i], 0.14, groove.stabType, 0.035)
    if (i % 2 === 1) noise(0.04, 0.025, 0, 7000)
    if (i % 8 === 4) noise(0.1, 0.06, 0, 1800)
    musicStep++
  }, stepMs)
}

export function stopMusic() {
  if (musicTimer !== null) { window.clearInterval(musicTimer); musicTimer = null }
}
