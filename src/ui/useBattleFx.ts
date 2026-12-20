import { useCallback, useEffect, useRef, useState } from 'react'
import type { BattleEvent } from '../engine'
import { playSfx } from '../lib/audio'
import { scaleMs, type BattleSpeed } from '../lib/battleSpeed'
import { animFromEvents, bannerFromEvents, popupsFromEvents, sfxForEvents } from './battleFx'
import type { Anim, Popup } from './types'

const POPUP_MS = 1300
const ANIM_MS = 950
const BANNER_MS = 1400

/**
 * Popup, banner and lunge bookkeeping. Each channel owns one timer, so a newer
 * action replaces the previous popup instead of being cleared by its timeout.
 * Speed only changes how long these effects stay up; it never touches the engine.
 */
export function useBattleFx(getSpeed: () => BattleSpeed) {
  const [popups, setPopups] = useState<Record<string, Popup>>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [anim, setAnim] = useState<Anim | null>(null)
  const animKey = useRef(0)
  const popupKey = useRef(0)
  const timers = useRef<{ popups?: number; anim?: number; banner?: number }>({})

  const clearTimer = (channel: 'popups' | 'anim' | 'banner') => {
    const id = timers.current[channel]
    if (id != null) window.clearTimeout(id)
    delete timers.current[channel]
  }

  const showEvents = useCallback((events: BattleEvent[]) => {
    const speed = getSpeed()
    const instant = speed === 'instant'
    const sfx = sfxForEvents(events)
    if (sfx && (!instant || sfx === 'win' || sfx === 'lose')) playSfx(sfx)
    if (instant) return
    const next = popupsFromEvents(events, () => ++popupKey.current)
    if (Object.keys(next).length) {
      clearTimer('popups')
      setPopups(next)
      timers.current.popups = window.setTimeout(() => setPopups({}), scaleMs(POPUP_MS, speed))
    }
    const nextAnim = animFromEvents(events, () => ++animKey.current)
    if (nextAnim) {
      clearTimer('anim')
      setAnim(nextAnim)
      timers.current.anim = window.setTimeout(() => setAnim(null), scaleMs(ANIM_MS, speed))
    }
    const nextBanner = bannerFromEvents(events)
    if (nextBanner) {
      clearTimer('banner')
      setBanner(nextBanner)
      timers.current.banner = window.setTimeout(() => setBanner(null), scaleMs(BANNER_MS, speed))
    }
  }, [getSpeed])

  const clearAnim = useCallback(() => {
    clearTimer('anim')
    setAnim(null)
  }, [])

  /** Drop every running effect now. The battle state and log are untouched. */
  const skip = useCallback(() => {
    clearTimer('popups'); clearTimer('anim'); clearTimer('banner')
    setPopups({})
    setAnim(null)
    setBanner(null)
  }, [])

  useEffect(() => () => {
    for (const id of Object.values(timers.current)) if (id != null) window.clearTimeout(id)
  }, [])

  return { popups, banner, anim, showEvents, clearAnim, skip }
}
