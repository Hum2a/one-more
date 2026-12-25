import { defaultAudioSettings, normalizeAudioSettings, type AudioBusSettings } from './audioSettings'
import { normalizeTheme, type ThemeId } from './theme'
import { TIP_IDS } from './codex'
import { normalizeBindings, type Keybindings } from './keybindings'
import { normalizeGamepadBindings, type GamepadBindings } from './gamepad'

export const TEXT_SIZES = ['normal', 'large', 'double'] as const
export type TextSize = (typeof TEXT_SIZES)[number]
export const MOTION_SETTINGS = ['system', 'reduce'] as const
export type MotionSetting = (typeof MOTION_SETTINGS)[number]
export const COLOUR_PALETTES = ['standard', 'blue-amber', 'rose-green'] as const
export type ColourPalette = (typeof COLOUR_PALETTES)[number]

export const QUALITY_TIERS = ['auto', 'low', 'medium', 'high'] as const
export type QualityTier = (typeof QUALITY_TIERS)[number]

export const LANGUAGES = ['en'] as const
export type LanguageId = (typeof LANGUAGES)[number]

export interface GamePrefs {
  confirmActions: boolean
  rememberLastAction: boolean
  recommendWeak: boolean
  textSize: TextSize
  motion: MotionSetting
  highContrast: boolean
  readingFont: boolean
  colourPalette: ColourPalette
  effectsOn: boolean
  quality: QualityTier
  language: LanguageId
  tutorialDone: boolean
  tipsSeen: string[]
  keybindings: Keybindings
  gamepadBindings: GamepadBindings
}

export function defaultPrefs(): GamePrefs {
  return {
    confirmActions: true,
    rememberLastAction: true,
    recommendWeak: true,
    textSize: 'normal',
    motion: 'system',
    highContrast: false,
    readingFont: false,
    colourPalette: 'standard',
    effectsOn: true,
    quality: 'auto',
    language: 'en',
    tutorialDone: false,
    tipsSeen: [],
    keybindings: normalizeBindings(null),
    gamepadBindings: normalizeGamepadBindings(null),
  }
}

function flag(value: unknown, fallback: boolean): boolean {
  if (value === true) return true
  if (value === false) return false
  return fallback
}

export function normalizePrefs(value: unknown): GamePrefs {
  const fallback = defaultPrefs()
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<GamePrefs>
  const textSize = TEXT_SIZES.includes(raw.textSize as TextSize) ? raw.textSize as TextSize : fallback.textSize
  const motion = MOTION_SETTINGS.includes(raw.motion as MotionSetting) ? raw.motion as MotionSetting : fallback.motion
  const colourPalette = COLOUR_PALETTES.includes(raw.colourPalette as ColourPalette) ? raw.colourPalette as ColourPalette : fallback.colourPalette
  const quality = QUALITY_TIERS.includes(raw.quality as QualityTier) ? raw.quality as QualityTier : fallback.quality
  const language = LANGUAGES.includes(raw.language as LanguageId) ? raw.language as LanguageId : fallback.language
  const tipsSeen = Array.isArray(raw.tipsSeen)
    ? raw.tipsSeen.filter((id): id is string => typeof id === 'string' && (TIP_IDS as readonly string[]).includes(id))
    : fallback.tipsSeen
  return {
    confirmActions: flag(raw.confirmActions, fallback.confirmActions),
    rememberLastAction: flag(raw.rememberLastAction, fallback.rememberLastAction),
    recommendWeak: flag(raw.recommendWeak, fallback.recommendWeak),
    textSize,
    motion,
    highContrast: flag(raw.highContrast, fallback.highContrast),
    readingFont: flag(raw.readingFont, fallback.readingFont),
    colourPalette,
    effectsOn: flag(raw.effectsOn, fallback.effectsOn),
    quality,
    language,
    tutorialDone: flag(raw.tutorialDone, fallback.tutorialDone),
    tipsSeen: [...new Set(tipsSeen)],
    keybindings: normalizeBindings(raw.keybindings),
    gamepadBindings: normalizeGamepadBindings(raw.gamepadBindings),
  }
}

export interface SaveSettingsV2 {
  theme: ThemeId
  muted: boolean
  musicOn: boolean
  audio: AudioBusSettings
}

export function schema2Settings(value: unknown): SaveSettingsV2 {
  const fallback = { theme: 'persona-5' as ThemeId, muted: false, musicOn: false, audio: defaultAudioSettings() }
  if (!value || typeof value !== 'object') return fallback
  const raw = value as Partial<SaveSettingsV2>
  return {
    theme: normalizeTheme(raw.theme),
    muted: raw.muted === true,
    musicOn: raw.musicOn === true,
    audio: normalizeAudioSettings(raw.audio ?? fallback.audio),
  }
}
