import { useCallback, useEffect, useRef, useState } from 'react'
import type { BattleEvent, BattleState } from '../engine'
import { playEventCues, stopSfx } from '../lib/audio'
import { speedFactor, type BattleSpeed } from '../lib/battleSpeed'
import { PresentationTimeline, browserFrameClock } from './timeline'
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
  const timeline = useRef<PresentationTimeline | null>(null)
  if (!timeline.current) timeline.current = new PresentationTimeline(browserFrameClock)
  const clearTimer = (channel: string) => timeline.current?.cancel(channel)

  const showEvents = useCallback((events: BattleEvent[]) => {
    const speed = getSpeed()
    const instant = speed === 'instant'
    timeline.current?.setSpeed(instant ? 1 : speedFactor(speed))
    if (instant) timeline.current?.dispose()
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
      timeline.current?.schedule('juice', 'vfx', Math.max(plan.hitStopMs, 380), () => setJuice(IDLE_JUICE))
      if (plan.hitStopMs > 0) {
        timeline.current?.schedule('hitStop', 'vfx', plan.hitStopMs, () => {
          setJuice((current) => ({ ...current, hitStop: false }))
        })
      }
    }
    const next = popupsFromEvents(events, () => ++popupKey.current)
    if (Object.keys(next).length) {
      setPopups(next)
      timeline.current?.schedule('popups', 'text', POPUP_MS + (plan?.hitStopMs ?? 0), () => setPopups({}))
    }
    const nextAnim = animFromEvents(events, () => ++animKey.current)
    if (nextAnim) {
      setAnim(nextAnim)
      timeline.current?.schedule('anim', 'motion', ANIM_MS + (plan?.hitStopMs ?? 0), () => setAnim(null))
    }
    const nextBanner = bannerFromEvents(events)
    if (nextBanner) {
      setBanner(nextBanner)
      timeline.current?.schedule('banner', 'text', BANNER_MS, () => setBanner(null))
    }
  }, [getSpeed, getBattle])

  const scheduleTurn = useCallback((key: string, delay: number, callback: () => void) => {
    const speed = getSpeed()
    timeline.current?.setSpeed(speed === 'instant' ? 1 : speedFactor(speed))
    timeline.current?.schedule(key, 'turn', speed === 'instant' ? 0 : delay, callback)
    return () => timeline.current?.cancel(key)
  }, [getSpeed])

  const clearAnim = useCallback(() => {
    clearTimer('anim')
    setAnim(null)
  }, [])

  const skip = useCallback(() => {
    timeline.current?.dispose()
    setPopups({})
    setAnim(null)
    setBanner(null)
    setJuice(IDLE_JUICE)
    stopSfx()
  }, [])

  useEffect(() => () => timeline.current?.dispose(), [])

  return { popups, banner, anim, juice, showEvents, clearAnim, skip, scheduleTurn }
}
