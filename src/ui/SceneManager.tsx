import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { PresentationTimeline, browserFrameClock } from './timeline'
import { prefersReducedMotion } from '../lib/juice'

import type { Screen } from './types'
export type Scene = Screen | 'results'
export type SceneTransition = 'diagonal' | 'shutter' | 'shatter' | 'fade'

/** A registry that 3D scenes can use to choose a pre-warm strategy. */
export function transitionFor(from: Scene, to: Scene): SceneTransition {
  if (from === 'home' && to === 'preview') return 'diagonal'
  if (from === 'preview' && to === 'battle') return 'shutter'
  if (to === 'shop') return 'shutter'
  if (to === 'results') return 'shatter'
  return 'fade'
}

const LABELS: Record<Scene, string> = {
  home: 'Main menu', preview: 'Team selection', battle: 'Combat', results: 'Outcome',
  settings: 'Preferences', codex: 'Reference', bestiary: 'Enemy guide', shop: 'Item shop', palace: 'Palace campaign', mementos: 'Depth map', challenge: 'Challenges', profile: 'Profile', compendium: 'Compendium', hotseat: 'Local PvP', lobby: 'Multiplayer lobby', online: 'Online match', raid: 'Co-op raid',
}

/** One host for all top-level screen changes, without remounting session state. */
export function SceneManager({ scene, children }: { scene: Scene; children: ReactNode }) {
  const previous = useRef(scene)
  const timeline = useRef<PresentationTimeline | null>(null)
  if (!timeline.current) timeline.current = new PresentationTimeline(browserFrameClock)
  const [transition, setTransition] = useState<SceneTransition | null>(null)
  const focusPending = useRef(false)

  useLayoutEffect(() => {
    if (previous.current === scene) return
    const from = previous.current
    previous.current = scene
    const reduced = prefersReducedMotion()
    const kind = transitionFor(from, scene)
    window.dispatchEvent(new CustomEvent('one-more:scene-enter', { detail: { from, to: scene, transition: kind } }))
    if (reduced) {
      if (transition !== null) {
        focusPending.current = true
        setTransition(null)
      } else focusScene()
      return
    }
    focusPending.current = true
    setTransition(kind)
    timeline.current?.schedule('scene', 'motion', 340, () => setTransition(null))
    return () => timeline.current?.cancel('scene')
  }, [scene])

  useLayoutEffect(() => {
    if (transition === null && focusPending.current) {
      focusPending.current = false
      focusScene()
    }
  }, [transition])

  useLayoutEffect(() => () => timeline.current?.dispose(), [])

  return (
    <div className="scene-host" data-scene={scene} data-transition={transition ?? 'none'}>
      <div className="scene-content" inert={transition !== null} aria-hidden={transition !== null}>{children}</div>
      {transition && <div className="scene-cover" aria-hidden="true" />}
      <span className="sr-only" role="status" aria-live="polite">{LABELS[scene]}</span>
    </div>
  )
}

function focusScene(): void {
  const main = document.querySelector<HTMLElement>('.scene-content main')
  if (!main) return
  main.tabIndex = -1
  main.focus({ preventScroll: true })
}
