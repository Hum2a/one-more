import { useCallback, useEffect, useRef, useState } from 'react'
import type { BattleEvent, BattleState } from '../engine'
import { playEventCues, stopSfx } from '../lib/audio'
import { scaleMs, type BattleSpeed } from '../lib/battleSpeed'
import {
  allowFlash, juiceKindFromEvents, planJuice, prefersReducedMotion, readJuiceSettings, recordFlash, vibrateIfAllowed,
  type JuicePlan,
} from '../lib/juice'
import { animFromEvents, bannerFromEvents, popupsFromEvents, sfxForEvents } from './battleFx'
import type { Anim, Popup } from './types'

const POPUP_MS = 1300
const ANIM_MS = 950
const BANNER_MS = 1400

export interface JuiceFx {
  shake: boolean
  flash: boolean
  hitStop: boolean
  kind: JuicePlan['kind'] | null
}

const IDLE_JUICE: JuiceFx = { shake: false, flash: false, hitStop: false, kind: null }

/**
 * Popup, banner, lunge, SFX and juice bookkeeping. Speed only changes how long
 * these effects stay up; it never touches the engine.
 */
export function useBattleFx(
  getSpeed: () => BattleSpeed,
  getBattle?: () => BattleState | null,
  getEffectsOn?: () => boolean,
) {
  const [popups, setPopups] = useState<Record<string, Popup>>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [anim, setAnim] = useState<Anim | null>(null)
  const [juice, setJuice] = useState<JuiceFx>(IDLE_JUICE)
  const animKey = useRef(0)
  const popupKey = useRef(0)
  const flashHistory = useRef<number[]>([])
  const timers = useRef<{ popups?: number; anim?: number; banner?: number; juice?: number; hitStop?: number }>({})

  const clearTimer = (channel: 'popups' | 'anim' | 'banner' | 'juice' | 'hitStop') => {
    const id = timers.current[channel]
    if (id != null) window.clearTimeout(id)
    delete timers.current[channel]
  }

  const showEvents = useCallback((events: BattleEvent[]) => {
    const speed = getSpeed()
    const instant = speed === 'instant'
    const sfx = sfxForEvents(events)
    if (!instant) playEventCues(events)
    else if (sfx === 'win' || sfx === 'lose') playEventCues(events.filter((event) => event.kind === 'win' || event.kind === 'lose'))
    if (instant) {
      setJuice(IDLE_JUICE)
      return
    }
    const battle = getBattle?.() ?? null
    const bossUids = new Set((battle?.enemies ?? []).filter((unit) => unit.boss).map((unit) => unit.uid))
    const bossHit = events.some((event) => event.targetUid != null && bossUids.has(event.targetUid))
    const settings = readJuiceSettings()
    if (getEffectsOn && !getEffectsOn()) settings.enabled = false
    const plan = planJuice(juiceKindFromEvents(events, bossHit), {
      speed,
      settings,
      reducedMotion: prefersReducedMotion(),
      bossHit,
    })
    if (plan) {
      const now = performance.now()
      const flashOk = plan.flashes > 0 && allowFlash(flashHistory.current, now)
      if (flashOk) flashHistory.current = recordFlash(flashHistory.current, now)
      setJuice({ shake: plan.shake, flash: flashOk, hitStop: plan.hitStopMs > 0, kind: plan.kind })
      if (plan.vibrate.length) vibrateIfAllowed(plan.vibrate)
      const juiceMs = scaleMs(Math.max(plan.hitStopMs, 380), speed)
      clearTimer('juice')
      timers.current.juice = window.setTimeout(() => setJuice(IDLE_JUICE), juiceMs)
      if (plan.hitStopMs > 0) {
        clearTimer('hitStop')
        timers.current.hitStop = window.setTimeout(() => {
          setJuice((current) => ({ ...current, hitStop: false }))
        }, plan.hitStopMs)
      }
    }
    const next = popupsFromEvents(events, () => ++popupKey.current)
    if (Object.keys(next).length) {
      clearTimer('popups')
      setPopups(next)
      timers.current.popups = window.setTimeout(() => setPopups({}), scaleMs(POPUP_MS, speed) + (plan?.hitStopMs ?? 0))
    }
    const nextAnim = animFromEvents(events, () => ++animKey.current)
    if (nextAnim) {
      clearTimer('anim')
      setAnim(nextAnim)
      timers.current.anim = window.setTimeout(() => setAnim(null), scaleMs(ANIM_MS, speed) + (plan?.hitStopMs ?? 0))
    }
    const nextBanner = bannerFromEvents(events)
    if (nextBanner) {
      clearTimer('banner')
      setBanner(nextBanner)
      timers.current.banner = window.setTimeout(() => setBanner(null), scaleMs(BANNER_MS, speed))
    }
  }, [getSpeed, getBattle])

  const clearAnim = useCallback(() => {
    clearTimer('anim')
    setAnim(null)
  }, [])

  const skip = useCallback(() => {
    clearTimer('popups'); clearTimer('anim'); clearTimer('banner'); clearTimer('juice'); clearTimer('hitStop')
    setPopups({})
    setAnim(null)
    setBanner(null)
    setJuice(IDLE_JUICE)
    stopSfx()
  }, [])

  useEffect(() => () => {
    for (const id of Object.values(timers.current)) if (id != null) window.clearTimeout(id)
  }, [])

  return { popups, banner, anim, juice, showEvents, clearAnim, skip }
}
