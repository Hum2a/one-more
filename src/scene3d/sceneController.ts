import { AmbientLight, BoxGeometry, Color, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Vector2, WebGLRenderer } from 'three'
import { unitPosition, type ScenePresentation } from './presentation'

/** Owns all GPU resources created by the 3D foundation. No battle state lives here. */
export interface SceneController { update: (presentation: ScenePresentation) => void; dispose: () => void }

export function createScene(canvas: HTMLCanvasElement, onFailure: () => void, onPick: (uid: string) => void): SceneController {
  let renderer: WebGLRenderer
  try {
    renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' })
  } catch {
    onFailure()
    return { update: () => undefined, dispose: () => undefined }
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
  const unitGeometry = new BoxGeometry(0.7, 1.1, 0.08)
  const unitMeshes = new Map<string, Mesh<BoxGeometry, MeshStandardMaterial>>()
  const raycaster = new Raycaster()
  const pointer = new Vector2()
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
  const onPointer = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects([...unitMeshes.values()])[0]
    if (hit?.object.userData.targetable) onPick(hit.object.userData.uid as string)
  }
  const update = ({ units, actorUid, targetUids }: ScenePresentation) => {
    const seen = new Set<string>()
    for (const unit of units) {
      seen.add(unit.uid)
      let mesh = unitMeshes.get(unit.uid)
      if (!mesh) {
        mesh = new Mesh(unitGeometry, new MeshStandardMaterial())
        scene.add(mesh)
        unitMeshes.set(unit.uid, mesh)
      }
      const [x, y, z] = unitPosition(unit)
      mesh.position.set(x, y, z)
      mesh.material.color.set(unit.accent || '#aaa')
      mesh.material.emissive.set(unit.uid === actorUid || targetUids.includes(unit.uid) ? '#444444' : '#000000')
      mesh.material.opacity = unit.alive ? 0.8 : 0.2
      mesh.material.transparent = true
      mesh.rotation.z = unit.down ? -Math.PI / 3 : 0
      mesh.userData = { uid: unit.uid, targetable: unit.targetable }
    }
    for (const [uid, mesh] of unitMeshes) {
      if (seen.has(uid)) continue
      scene.remove(mesh)
      mesh.material.dispose()
      unitMeshes.delete(uid)
    }
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  canvas.addEventListener('pointerup', onPointer)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVisibility)
  resize()

  return { update, dispose: () => {
    disposed = true
    if (frame) cancelAnimationFrame(frame)
    observer.disconnect()
    canvas.removeEventListener('pointerup', onPointer)
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    document.removeEventListener('visibilitychange', onVisibility)
    for (const mesh of unitMeshes.values()) mesh.material.dispose()
    unitGeometry.dispose()
    geometry.dispose()
    material.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  } }
}
