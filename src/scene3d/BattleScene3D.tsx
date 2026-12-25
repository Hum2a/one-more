import { useEffect, useRef, useState } from 'react'

/** A presentation-only canvas. The battle HUD and unit controls stay in the DOM. */
export default function BattleScene3D() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || failed) return
    let cancelled = false
    let dispose: (() => void) | undefined
    import('./sceneController').then(({ createScene }) => {
      if (!cancelled) dispose = createScene(canvas, () => setFailed(true))
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; dispose?.() }
  }, [failed])

  if (failed) return null
  return <canvas ref={canvasRef} className="battle-scene-3d" aria-hidden="true" />
}
