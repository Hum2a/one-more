import { useCallback, useRef, useState } from 'react'
import type { BattleEvent } from '../engine'
import { playSfx } from '../lib/audio'
import { animFromEvents, bannerFromEvents, popupsFromEvents, sfxForEvents } from './battleFx'
import type { Anim, Popup } from './types'

/** Popup, banner and lunge bookkeeping. Later animation work can replace this hook. */
export function useBattleFx() {
  const [popups, setPopups] = useState<Record<string, Popup>>({})
  const [banner, setBanner] = useState<string | null>(null)
  const [anim, setAnim] = useState<Anim | null>(null)
  const animKey = useRef(0)
  const popupKey = useRef(0)

  const showEvents = useCallback((events: BattleEvent[]) => {
    const sfx = sfxForEvents(events)
    if (sfx) playSfx(sfx)
    const next = popupsFromEvents(events, () => ++popupKey.current)
    if (Object.keys(next).length) {
      setPopups(next)
      window.setTimeout(() => setPopups({}), 1300)
    }
    const nextAnim = animFromEvents(events, () => ++animKey.current)
    if (nextAnim) {
      setAnim(nextAnim)
      window.setTimeout(() => setAnim(null), 950)
    }
    const nextBanner = bannerFromEvents(events)
    if (nextBanner) {
      setBanner(nextBanner)
      window.setTimeout(() => setBanner(null), 1400)
    }
  }, [])

  const clearAnim = useCallback(() => setAnim(null), [])

  return { popups, banner, anim, showEvents, clearAnim }
}
