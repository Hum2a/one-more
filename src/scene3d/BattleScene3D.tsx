import { useEffect, useRef, useState } from 'react'
import type { ScenePresentation } from './presentation'

/** A presentation-only canvas. The battle HUD and unit controls stay in the DOM. */
export default function BattleScene3D({ presentation, onPick }: { presentation: ScenePresentation; onPick: (uid: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)
  const sceneRef = useRef<import('./sceneController').SceneController | null>(null)
  const latestRef = useRef({ presentation, onPick })
  latestRef.current = { presentation, onPick }

  useEffect(() => { sceneRef.current?.update(presentation) }, [presentation])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || failed) return
    let cancelled = false
    let dispose: (() => void) | undefined
    import('./sceneController').then(({ createScene }) => {
      if (!cancelled) {
        const scene = createScene(canvas, () => setFailed(true), (uid) => latestRef.current.onPick(uid))
        sceneRef.current = scene
        scene.update(latestRef.current.presentation)
        dispose = () => { sceneRef.current = null; scene.dispose() }
      }
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; dispose?.() }
  }, [failed])

  if (failed) return null
  return <canvas ref={canvasRef} className="battle-scene-3d" aria-hidden="true" />
}
