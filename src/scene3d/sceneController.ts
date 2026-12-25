import { AmbientLight, Color, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, WebGLRenderer } from 'three'

/** Owns all GPU resources created by the 3D foundation. No battle state lives here. */
export function createScene(canvas: HTMLCanvasElement, onFailure: () => void): () => void {
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' })
  } catch {
    onFailure()
    return () => undefined
  }
  const scene = new Scene()
  scene.background = new Color('#150e18')
  scene.add(new AmbientLight('#fff0e8', 2))
  const camera = new PerspectiveCamera(46, 1, 0.1, 100)
  camera.position.set(0, 3, 7)
  camera.lookAt(0, 0, 0)
  const geometry = new PlaneGeometry(12, 8)
  const material = new MeshStandardMaterial({ color: '#38212d', roughness: 1 })
  const ground = new Mesh(geometry, material)
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1.25
  scene.add(ground)
  let frame = 0
  let disposed = false
  let lost = false

  const draw = () => {
    frame = 0
    if (!disposed && !lost && !document.hidden) renderer.render(scene, camera)
  }
  const invalidate = () => {
    if (!frame && !disposed && !lost && !document.hidden) frame = requestAnimationFrame(draw)
  }
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height, false)
    invalidate()
  }
  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    if (frame) cancelAnimationFrame(frame)
    frame = 0
  }
  const onRestored = () => { lost = false; resize() }
  const onVisibility = () => { if (!document.hidden) invalidate() }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVisibility)
  resize()

  return () => {
    disposed = true
    if (frame) cancelAnimationFrame(frame)
    observer.disconnect()
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    document.removeEventListener('visibilitychange', onVisibility)
    geometry.dispose()
    material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
}
