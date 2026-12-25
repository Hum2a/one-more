import { useEffect, useState } from 'react'
import {
  applyAudioSettings, AUDIO_BUSES, defaultAudioSettings, getAudioSettings, setBusMuted, setBusVolume, subscribeAudioSettings,
  type AudioBus,
} from '../../lib/audio'
import { COLOUR_PALETTES, LANGUAGES, MOTION_SETTINGS, QUALITY_TIERS, TEXT_SIZES } from '../../lib/prefs'
import { THEMES } from '../../lib/theme'
import { BATTLE_SPEEDS, SPEED_LABEL } from '../../lib/battleSpeed'
import { HomeBackdrop } from '../../components/combat'
import { KeyHint } from '../../lib/useKeyboard'
import { useSession } from '../../ui/SessionProvider'
import { SaveSlots } from '../home/SaveSlots'
import { BINDING_ACTIONS, DEFAULT_BINDINGS, bindingError, type BindingAction } from '../../lib/keybindings'
import { DEFAULT_GAMEPAD_BINDINGS, GAMEPAD_PROMPTS, gamepadBindingError } from '../../lib/gamepad'
import { readJuiceSettings, writeJuiceSettings } from '../../lib/juice'
import { CloudSyncSettings } from './CloudSyncSettings'

const BUS_LABEL: Record<AudioBus, string> = {
  master: 'Master',
  music: 'Music',
  sfx: 'SFX',
  voice: 'Voice',
  ui: 'UI',
}

export function SettingsScreen() {
  const {
    theme, setTheme, muted, setMutedUi, musicOn, toggleMusic, prefs, setPrefs, speed, setSpeed, setScreen,
    startTutorial, resetTips, forgetBestiary, resetSaveData,
  } = useSession()
  const [audio, setAudio] = useState(getAudioSettings)
  const [resetArmed, setResetArmed] = useState(false)
  const [capturing, setCapturing] = useState<BindingAction | null>(null)
  const [bindingNotice, setBindingNotice] = useState('')
  const [gamepadNotice, setGamepadNotice] = useState('')
  const [haptics, setHaptics] = useState(() => readJuiceSettings().haptics)
  useEffect(() => subscribeAudioSettings((next) => setAudio(next)), [])

  return (
    <main className="app meta settings" data-theme={theme}>
      <HomeBackdrop />
      <header className="hero">
        <button type="button" className="ghost-btn" onClick={() => setScreen('home')}>← Menu<KeyHint>Esc</KeyHint></button>
        <p className="kicker">Preferences</p>
        <h1>SETTINGS</h1>
        <p className="tagline">Changes apply immediately and persist in the save.</p>
      </header>

      <section aria-labelledby="audio-heading">
        <h2 id="audio-heading">Audio</h2>
        <div className="command-row">
          <button type="button" className="ghost-btn" aria-pressed={muted} onClick={() => setMutedUi(!muted)}>{muted ? 'Muted' : 'Sound'}</button>
          <button type="button" className="ghost-btn" aria-pressed={musicOn} onClick={toggleMusic}>{musicOn ? '♪ On' : '♪ Off'}</button>
        </div>
        {AUDIO_BUSES.map((bus) => (
          <div key={bus} className="setting-row">
            <label htmlFor={`vol-${bus}`}>{BUS_LABEL[bus]}</label>
            <input
              id={`vol-${bus}`}
              type="range"
              min={0}
              max={100}
              value={Math.round(audio[bus].volume * 100)}
              aria-valuetext={`${Math.round(audio[bus].volume * 100)} percent`}
              onChange={(event) => setBusVolume(bus, Number(event.target.value) / 100)}
            />
            <button type="button" className="ghost-btn" aria-pressed={audio[bus].muted} onClick={() => setBusMuted(bus, !audio[bus].muted)}>
              {audio[bus].muted ? 'Bus muted' : 'Bus on'}
            </button>
          </div>
        ))}
        <button type="button" className="ghost-btn" onClick={() => applyAudioSettings(defaultAudioSettings())}>Reset mix</button>
      </section>

      <section aria-labelledby="gameplay-heading">
        <h2 id="gameplay-heading">Gameplay</h2>
        <h3 className="speed-heading">Battle speed</h3>
        <div className="speed-control" role="group" aria-label="Battle speed">
          {BATTLE_SPEEDS.map((option) => (
            <button key={option} type="button" className={speed === option ? 'selected' : ''} aria-pressed={speed === option} onClick={() => setSpeed(option)}>
              {SPEED_LABEL[option]}
            </button>
          ))}
        </div>
        <label className="setting-check">
          <input type="checkbox" checked={prefs.confirmActions} onChange={(event) => setPrefs({ confirmActions: event.target.checked })} />
          Confirm before escape, items, and Down Shot
        </label>
        <label className="setting-check">
          <input type="checkbox" checked={prefs.rememberLastAction} onChange={(event) => setPrefs({ rememberLastAction: event.target.checked })} />
          Remember last skill and item per thief
        </label>
        <label className="setting-check">
          <input type="checkbox" checked={prefs.recommendWeak} onChange={(event) => setPrefs({ recommendWeak: event.target.checked })} />
          Highlight known weaknesses
        </label>
      </section>

      <section aria-labelledby="bindings-heading">
        <h2 id="bindings-heading">Keyboard controls</h2>
        <p className="save-note">Select an action, then press its new key. Space, Backspace, arrows, and WASD navigation remain available.</p>
        {BINDING_ACTIONS.map((action) => (
          <div className="setting-row" key={action}>
            <span>{action.replaceAll('-', ' ')}</span>
            <button type="button" className="ghost-btn" aria-label={`Rebind ${action.replaceAll('-', ' ')}: ${capturing === action ? 'Press a key…' : prefs.keybindings[action]}`} onClick={() => { setCapturing(action); setBindingNotice('') }}
              onKeyDown={(event) => {
                if (capturing !== action) return
                event.preventDefault()
                event.stopPropagation()
                const error = bindingError(prefs.keybindings, action, event.key)
                if (error) { setBindingNotice(error); return }
                setPrefs({ keybindings: { ...prefs.keybindings, [action]: event.key.length === 1 ? event.key.toLowerCase() : event.key } })
                setBindingNotice(`${action.replaceAll('-', ' ')} set to ${event.key}.`)
                setCapturing(null)
              }}>
              {capturing === action ? 'Press a key…' : prefs.keybindings[action]}
            </button>
          </div>
        ))}
        {capturing && <button type="button" className="ghost-btn" onClick={() => setCapturing(null)}>Cancel key capture</button>}
        <p role="status" aria-live="polite" className="save-note">{bindingNotice}</p>
        <button type="button" className="ghost-btn" onClick={() => { setPrefs({ keybindings: { ...DEFAULT_BINDINGS } }); setCapturing(null); setBindingNotice('Keyboard controls reset.') }}>Reset keyboard controls</button>
      </section>

      <section aria-labelledby="controller-heading">
        <h2 id="controller-heading">Controller</h2>
        <p className="save-note">Any standard gamepad can navigate menus and battle. Directional pad and left stick navigate; buttons use the assignments below. Connect or disconnect at any time.</p>
        {BINDING_ACTIONS.map((action) => (
          <label className="setting-row" key={action}>
            {action.replaceAll('-', ' ')}
            <select value={prefs.gamepadBindings[action]} onChange={(event) => {
              const button = Number(event.target.value)
              const error = gamepadBindingError(prefs.gamepadBindings, action, button)
              if (error) { setGamepadNotice(error); return }
              setPrefs({ gamepadBindings: { ...prefs.gamepadBindings, [action]: button } })
              setGamepadNotice(`${action.replaceAll('-', ' ')} controller button updated.`)
            }}>
              <option value={-1}>Unassigned</option>
              {Object.entries(GAMEPAD_PROMPTS).map(([button, label]) => <option key={button} value={button}>{label}</option>)}
            </select>
          </label>
        ))}
        <p className="save-note" role="status" aria-live="polite">{gamepadNotice}</p>
        <label className="setting-check"><input type="checkbox" checked={haptics} onChange={(event) => {
          setHaptics(event.target.checked)
          writeJuiceSettings({ ...readJuiceSettings(), haptics: event.target.checked })
        }} />Vibration on hits and critical attacks</label>
        <button type="button" className="ghost-btn" onClick={() => { setPrefs({ gamepadBindings: { ...DEFAULT_GAMEPAD_BINDINGS } }); setGamepadNotice('Controller buttons reset.') }}>Reset controller buttons</button>
      </section>

      <section aria-labelledby="display-heading">
        <h2 id="display-heading">Display</h2>
        <div className="theme-grid">
          {THEMES.map((entry) => (
            <button key={entry.id} type="button" className={`theme-card ${theme === entry.id ? 'selected' : ''}`} aria-pressed={theme === entry.id} onClick={() => setTheme(entry.id)}>
              <strong>{entry.mark} {entry.name}</strong><span>{entry.blurb}</span>
            </button>
          ))}
        </div>
        <label className="setting-row">
          Text size
          <select value={prefs.textSize} onChange={(event) => setPrefs({ textSize: event.target.value as typeof prefs.textSize })}>
            {TEXT_SIZES.map((size) => <option key={size} value={size}>{size === 'double' ? '200%' : size === 'large' ? 'Large' : 'Normal'}</option>)}
          </select>
        </label>
        <label className="setting-check">
          <input type="checkbox" checked={prefs.effectsOn} onChange={(event) => setPrefs({ effectsOn: event.target.checked })} />
          Battle effects
        </label>
        <label className="setting-row">
          Quality
          <select value={prefs.quality} onChange={(event) => setPrefs({ quality: event.target.value as typeof prefs.quality })}>
            {QUALITY_TIERS.map((tier) => <option key={tier} value={tier}>{tier[0].toUpperCase() + tier.slice(1)}</option>)}
          </select>
        </label>
        <p className="save-note">Auto picks a tier from device capabilities. Your selection takes effect immediately.</p>
        <label className="setting-row">
          Language
          <select value={prefs.language} disabled aria-disabled="true">
            {LANGUAGES.map((lang) => <option key={lang} value={lang}>English</option>)}
          </select>
        </label>
        <p className="save-note">More languages are not wired yet. Strings are already keyed for translation.</p>
      </section>

      <section aria-labelledby="access-heading">
        <h2 id="access-heading">Accessibility</h2>
        <label className="setting-row">Motion
          <select value={prefs.motion} onChange={(event) => setPrefs({ motion: event.target.value as typeof prefs.motion })}>
            {MOTION_SETTINGS.map((option) => <option key={option} value={option}>{option === 'reduce' ? 'Reduce motion and flashes' : 'Follow device setting'}</option>)}
          </select>
        </label>
        <label className="setting-check"><input type="checkbox" checked={prefs.highContrast} onChange={(event) => setPrefs({ highContrast: event.target.checked })} />High contrast</label>
        <label className="setting-check"><input type="checkbox" checked={prefs.readingFont} onChange={(event) => setPrefs({ readingFont: event.target.checked })} />Reading font with wider spacing</label>
        <label className="setting-row">Affinity palette
          <select value={prefs.colourPalette} onChange={(event) => setPrefs({ colourPalette: event.target.value as typeof prefs.colourPalette })}>
            {COLOUR_PALETTES.map((palette) => <option key={palette} value={palette}>{palette === 'standard' ? 'Standard' : palette === 'blue-amber' ? 'Blue and amber' : 'Rose and green'}</option>)}
          </select>
        </label>
        <p className="save-note">Affinity badges also show letters and names, so colour is never the only signal. Keyboard shortcuts are listed from Help (?).</p>
      </section>

      <section aria-labelledby="learn-heading">
        <h2 id="learn-heading">Learn</h2>
        <div className="command-row">
          <button type="button" className="command" onClick={() => startTutorial()}>Replay guided battle</button>
          <button type="button" className="command" onClick={() => setScreen('codex')}>Open codex</button>
          <button type="button" className="command" onClick={() => resetTips()}>Reset tips</button>
          <button type="button" className="command" onClick={() => forgetBestiary()}>Forget affinities</button>
        </div>
      </section>

      <CloudSyncSettings />

      <section aria-labelledby="data-heading">
        <h2 id="data-heading">Data</h2>
        <SaveSlots />
        {resetArmed ? (
          <div className="confirm-panel" role="dialog" aria-labelledby="reset-title">
            <h3 id="reset-title">Reset all save data?</h3>
            <p>Wallet, slots, settings, tutorial flags, and the bestiary go back to defaults.</p>
            <div className="command-row">
              <button type="button" className="command primary" onClick={() => { resetSaveData(); setResetArmed(false) }}>Reset</button>
              <button type="button" className="command" onClick={() => setResetArmed(false)}>Cancel</button>
            </div>
          </div>
        ) : (
          <button type="button" className="command" onClick={() => setResetArmed(true)}>Reset to defaults</button>
        )}
      </section>

      <section className="howto" aria-labelledby="about-heading">
        <h2 id="about-heading">About</h2>
        <p>Unofficial fan project, not affiliated with Atlus. Original presentation and synthesized audio; names and game facts belong to their owners.</p>
      </section>
      <footer>Unofficial fan project, not affiliated with Atlus.</footer>
    </main>
  )
}
