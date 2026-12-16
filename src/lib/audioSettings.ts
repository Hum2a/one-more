/** Slider values for the mixer. Settings (#65) reads and writes this shape. */

export const AUDIO_BUSES = ['master', 'music', 'sfx', 'voice', 'ui'] as const
export type AudioBus = (typeof AUDIO_BUSES)[number]
export type ChannelBus = Exclude<AudioBus, 'master'>
export const CHANNEL_BUSES = ['music', 'sfx', 'voice', 'ui'] as const

export interface BusLevel {
  /** Linear gain, 1 = unity. The engine applies its own master trim on top. */
  volume: number
  muted: boolean
}

export type AudioBusSettings = Record<AudioBus, BusLevel>

export function isAudioBus(value: string): value is AudioBus {
  return (AUDIO_BUSES as readonly string[]).includes(value)
}

export function isChannelBus(value: string): value is ChannelBus {
  return (CHANNEL_BUSES as readonly string[]).includes(value)
}

export function defaultAudioSettings(): AudioBusSettings {
  return {
    master: { volume: 1, muted: false },
    music: { volume: 1, muted: false },
    sfx: { volume: 1, muted: false },
    voice: { volume: 1, muted: false },
    ui: { volume: 1, muted: false },
  }
}

export function clampVolume(value: number, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  if (value <= 0) return 0
  if (value >= 1) return 1
  return value
}

export function normalizeAudioSettings(value: unknown): AudioBusSettings {
  const fallback = defaultAudioSettings()
  const raw = value && typeof value === 'object' ? value as Partial<Record<AudioBus, unknown>> : {}
  const settings = defaultAudioSettings()
  for (const bus of AUDIO_BUSES) {
    settings[bus] = normalizeBusLevel(raw[bus], fallback[bus])
  }
  return settings
}

function normalizeBusLevel(value: unknown, fallback: BusLevel): BusLevel {
  if (!value || typeof value !== 'object') return { ...fallback }
  const raw = value as Partial<BusLevel>
  return {
    volume: clampVolume(raw.volume ?? fallback.volume, fallback.volume),
    muted: raw.muted === true,
  }
}

export function audioSettingsEqual(a: AudioBusSettings, b: AudioBusSettings): boolean {
  return AUDIO_BUSES.every((bus) => a[bus].volume === b[bus].volume && a[bus].muted === b[bus].muted)
}

export function cloneAudioSettings(settings: AudioBusSettings): AudioBusSettings {
  const copy = defaultAudioSettings()
  for (const bus of AUDIO_BUSES) copy[bus] = { ...settings[bus] }
  return copy
}
