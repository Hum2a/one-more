import { AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, CircleGeometry, Color, DirectionalLight, DoubleSide, EdgesGeometry, Fog, InstancedMesh, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, MeshToonMaterial, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Raycaster, Scene, Texture, TextureLoader, Vector2, WebGLRenderer } from 'three'
import { unitPosition, type SceneArena, type ScenePresentation } from './presentation'
import { cameraPose } from './cameraRig'
import { SHOTS, advanceShot, cinematicPose, idleShot } from './cinematics'
import { MAX_PARTICLES, allOutPhase, effectFor, effectPoints } from './vfx'
import { activePostFlags, createPostEffects } from './postEffects'
import { fitsTextureBudget, textureBytes } from './textureBudget'
import { pickTarget } from './targeting'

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
  const post = createPostEffects()
  scene.background = new Color('#150e18')
  const ambient = new AmbientLight('#fff0e8', 2)
  scene.add(ambient)
  const keyLight = new DirectionalLight('#fff7e4', 1.4)
  keyLight.position.set(-3, 6, 4)
  scene.add(keyLight)
  const camera = new PerspectiveCamera(46, 1, 0.1, 100)
  camera.position.set(0, 3, 7)
  camera.lookAt(0, 0, 0)
  const geometry = new PlaneGeometry(12, 8)
  const material = new MeshStandardMaterial({ color: '#38212d', roughness: 1 })
  const ground = new Mesh(geometry, material)
  let arenaId = ''
  let arenaProps: Mesh<BoxGeometry, MeshToonMaterial>[] = []
  const clearArenaProps = () => {
    for (const prop of arenaProps) {
      scene.remove(prop)
      for (const child of prop.children) if (child instanceof LineSegments) {
        child.geometry.dispose()
        if (child.material instanceof LineBasicMaterial) child.material.dispose()
      }
      prop.geometry.dispose()
      prop.material.dispose()
    }
    arenaProps = []
  }
  const setArena = (arena: SceneArena) => {
    if (arena.id === arenaId) return
    arenaId = arena.id
    clearArenaProps()
    scene.background = new Color(arena.sky)
    scene.fog = new Fog(arena.fog.color, arena.fog.near, arena.fog.far)
    material.color.set(arena.ground)
    ambient.color.set(arena.light.color)
    ambient.intensity = arena.light.intensity
    for (const spec of arena.props) {
      const prop = new Mesh(
        new BoxGeometry(spec.width ?? (spec.kind === 'pillar' ? 0.45 : 1.4), spec.height ?? (spec.kind === 'pillar' ? 3 : 1.5), 0.3),
        new MeshToonMaterial({ color: spec.color }),
      )
      const outline = new LineSegments(new EdgesGeometry(prop.geometry), new LineBasicMaterial({ color: '#130f18', transparent: true, opacity: 0.85 }))
      prop.add(outline)
      prop.position.set(spec.x, (spec.height ?? (spec.kind === 'pillar' ? 3 : 1.5)) / 2 - 1.25, spec.z)
      scene.add(prop)
      arenaProps.push(prop)
    }
    invalidate()
  }
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -1.25
  scene.add(ground)
  const unitGeometry = new BoxGeometry(0.7, 1.1, 0.08)
  const billboardGeometry = new PlaneGeometry(1, 1)
  const loader = new TextureLoader()
  const textures = new Map<string, { texture: Texture; refs: number; bytes: number; failed: boolean }>()
  let textureBudgetUsed = 0
  const fallbackTexture = (url: string) => {
    const entry = textures.get(url)
    if (!entry) return
    textureBudgetUsed -= entry.bytes
    entry.bytes = 0
    entry.failed = true
    entry.texture.dispose()
    for (const [uid, current] of unitUrls) if (current === url) {
      const mesh = unitMeshes.get(uid)
      if (mesh) {
        mesh.material.map = null
        mesh.geometry = unitGeometry
        mesh.scale.set(1, 1, 1)
        mesh.material.alphaTest = 0
        mesh.material.needsUpdate = true
      }
    }
    invalidate()
  }
  const unitUrls = new Map<string, string>()
  const releaseTexture = (url: string) => {
    const entry = textures.get(url)
    if (!entry) return
    entry.refs--
    if (entry.refs === 0) { textureBudgetUsed -= entry.bytes; entry.texture.dispose(); textures.delete(url) }
  }
  const acquireTexture = (url: string): Texture | null => {
    const entry = textures.get(url)
    if (entry) { entry.refs++; return entry.failed ? null : entry.texture }
    const texture = loader.load(url, (loaded) => {
      if (disposed || textures.get(url)?.texture !== loaded) { loaded.dispose(); return }
      const image = loaded.image as { width?: number; height?: number } | undefined
      const bytes = textureBytes(image?.width, image?.height)
      if (!fitsTextureBudget(textureBudgetUsed + summonBytes, bytes)) { fallbackTexture(url); return }
      const entry = textures.get(url)
      if (!entry) return
      entry.bytes = bytes
      textureBudgetUsed += bytes
      const ratio = image?.width && image?.height ? image.width / image.height : 0.7
      for (const [uid, current] of unitUrls) if (current === url) {
        const mesh = unitMeshes.get(uid)
        if (mesh) mesh.scale.set(Math.min(1.7, Math.max(0.5, ratio * 1.25)), 1.25, 1)
      }
      invalidate()
    }, undefined, () => {
      if (!disposed && textures.get(url)?.texture === texture) fallbackTexture(url)
    })
    texture.colorSpace = 'srgb'
    textures.set(url, { texture, refs: 1, bytes: 0, failed: false })
    return texture
  }
  const unitMeshes = new Map<string, Mesh<BoxGeometry | PlaneGeometry, MeshStandardMaterial>>()
  const effectGeometry = new BufferGeometry()
  const effectPosition = new BufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3)
  effectGeometry.setAttribute('position', effectPosition)
  effectGeometry.setDrawRange(0, 0)
  const effectMaterial = new PointsMaterial({ color: '#fff', size: 0.12, transparent: true, depthWrite: false })
  const particles = new Points(effectGeometry, effectMaterial)
  particles.frustumCulled = false
  scene.add(particles)
  const apparition = new Mesh(billboardGeometry, new MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, alphaTest: 0.08, side: DoubleSide }))
  apparition.visible = false
  scene.add(apparition)
  let summonUrl: string | null = null
  let summonTexture: Texture | null = null
  let summonBytes = 0
  const updateSummon = (url: string | null) => {
    if (summonUrl === url) return
    summonUrl = url
    summonTexture?.dispose()
    summonTexture = null
    summonBytes = 0
    apparition.material.map = null
    apparition.visible = false
    if (url) summonTexture = loader.load(url, (texture) => {
      if (disposed || summonUrl !== url || summonTexture !== texture) { texture.dispose(); return }
      const image = texture.image as { width?: number; height?: number } | undefined
      const bytes = textureBytes(image?.width, image?.height)
      if (!fitsTextureBudget(textureBudgetUsed, bytes)) { texture.dispose(); summonTexture = null; return }
      summonBytes = bytes
      texture.colorSpace = 'srgb'
      apparition.material.map = texture
      apparition.material.needsUpdate = true
      invalidate()
    }, undefined, () => {
      if (summonUrl === url) { apparition.material.map = null; apparition.visible = false; invalidate() }
    })
  }
  const shadowGeometry = new CircleGeometry(0.55, 12)
  shadowGeometry.rotateX(-Math.PI / 2)
  const shadowMaterial = new MeshBasicMaterial({ color: '#201521', transparent: true, opacity: 0.44, depthWrite: false })
  // One instanced draw for up to nine actors.
  const shadows = new InstancedMesh(shadowGeometry, shadowMaterial, 9)
  shadows.count = 0
  shadows.frustumCulled = false
  scene.add(shadows)
  const shadowMatrix = new Matrix4()
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  let frame = 0
  let disposed = false
  let lost = false
  let lossTimer: number | undefined

  let current: ScenePresentation | null = null
  let hoveredUid: string | null = null
  let clock = idleShot()
  let lastTime: number | undefined
  const draw = (time: number) => {
    frame = 0
    if (disposed || lost || document.hidden) { lastTime = undefined; return }
    if (current) {
      clock = advanceShot(clock, {
        key: current.animationKey, kind: current.animationKind,
        speed: current.animationSpeed ?? 1, reducedMotion: current.reducedMotion ?? false,
        hitStop: current.hitStop ?? false,
      }, lastTime === undefined ? 0 : Math.min(100, time - lastTime))
      const focusUids = clock.kind === 'duo' ? current.targetUids : [current.actorUid ?? '', ...current.targetUids]
      const pose = cinematicPose(camera.aspect, current.units, focusUids, clock, current.reducedMotion ?? false, current.participantUids)
      camera.position.set(...pose.position)
      camera.fov = pose.fov
      camera.lookAt(...pose.target)
      camera.updateProjectionMatrix()
      for (const mesh of unitMeshes.values()) {
        mesh.quaternion.copy(camera.quaternion)
        if (mesh.userData.down) mesh.rotateZ(-Math.PI / 3)
      }
    }
    for (const [uid, mesh] of unitMeshes) {
      const isActionUnit = uid === current?.actorUid || current?.participantUids?.includes(uid) || current?.targetUids.includes(uid)
      mesh.material.emissive.set(uid === hoveredUid ? '#a37825' : isActionUnit ? '#444444' : '#000000')
    }
    effectGeometry.setDrawRange(0, 0)
    apparition.visible = false
    if (current && clock.kind && current.effectsOn) {
      const t = clock.elapsed / SHOTS[clock.kind].duration
      const reduced = current.reducedMotion || current.lowQuality
      const isAllOut = current.animationKind === 'all-out'
      const effect = effectFor(current.effectElement, isAllOut)
      const targets = current.units.filter((u) => current?.targetUids.includes(u.uid))
      const center = targets.length ? targets.reduce((p, u) => {
        const [x, y, z] = unitPosition(u)
        return [p[0] + x / targets.length, p[1] + y / targets.length, p[2] + z / targets.length]
      }, [0, 0, 0]) : [0, 0, 0]
      if (effect && (!isAllOut || allOutPhase(t) === 'brawl')) {
        const points = effectPoints(effect, reduced ? 0.4 : t, Boolean(reduced))
        effectPosition.array.set(points)
        effectPosition.needsUpdate = true
        effectGeometry.setDrawRange(0, points.length / 3)
        particles.position.set(center[0], center[1], center[2])
        effectMaterial.color.set(effect.color)
        effectMaterial.size = isAllOut ? 0.23 : 0.12
        effectMaterial.opacity = reduced ? 0.45 : Math.sin(Math.PI * t) * 0.8
      }
      if (isAllOut && allOutPhase(t) === 'finisher' && !reduced) {
        for (const mentor of current.units.filter((u) => u.side === 'party' && u.alive && !u.down)) {
          const mesh = unitMeshes.get(mentor.uid)
          if (mesh) mesh.position.y = 0.2
        }
      } else {
        for (const mesh of unitMeshes.values()) mesh.position.y = 0
      }
      const caster = current.units.find((u) => u.uid === current?.actorUid)
      if (caster && apparition.material.map && !reduced && t < 0.55) {
        const [x, y, z] = unitPosition(caster)
        const image = apparition.material.map.image as { width?: number; height?: number } | undefined
        const ratio = image?.width && image?.height ? image.width / image.height : 0.7
        apparition.position.set(x, y + 0.65, z - 0.35)
        apparition.scale.set(Math.min(1.8, ratio * 1.8), 1.8, 1)
        apparition.quaternion.copy(camera.quaternion)
        apparition.material.opacity = 0.42 * Math.sin(Math.PI * t / 0.55)
        apparition.visible = true
      }
    } else {
      for (const mesh of unitMeshes.values()) mesh.position.y = 0
    }
    try {
      post.draw(renderer, scene, camera, activePostFlags(current?.effectsOn ?? false, current?.lowQuality ?? false, current?.reducedMotion ?? false, clock.kind === 'hero' || clock.kind === 'push-in'))
    } catch { onFailure(); return }
    lastTime = clock.kind ? time : undefined
    if (clock.kind) invalidate()
  }
  const invalidate = () => {
    if (!frame && !disposed && !lost && !document.hidden) frame = requestAnimationFrame(draw)
  }
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect()
    if (!width || !height) return
    camera.aspect = width / height
    const pose = cameraPose(camera.aspect)
    camera.fov = pose.fov
    camera.position.set(0, pose.height, pose.distance)
    camera.lookAt(0, pose.targetY, 0)
    camera.updateProjectionMatrix()
    for (const mesh of unitMeshes.values()) mesh.quaternion.copy(camera.quaternion)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, current?.lowQuality ? 1 : 2))
    renderer.setSize(width, height, false)
    invalidate()
  }
  const onLost = (event: Event) => {
    event.preventDefault()
    lost = true
    lastTime = undefined
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    if (lossTimer !== undefined) window.clearTimeout(lossTimer)
    lossTimer = window.setTimeout(onFailure, 2000)
  }
  const onRestored = () => {
    if (lossTimer !== undefined) window.clearTimeout(lossTimer)
    lossTimer = undefined
    lost = false
    resize()
  }
  const onVisibility = () => { lastTime = undefined; if (!document.hidden) invalidate() }
  const targetAt = (event: PointerEvent): string | null => {
    if (!current || lost || disposed) return null
    // DOM units are authoritative and retain hit targets, keyboard, controller and accessibility.
    const domUnit = event.target instanceof Element ? event.target.closest('[data-unit-uid]') : null
    if (domUnit) return pickTarget(current.units, domUnit.getAttribute('data-unit-uid') ?? undefined)
    if (event.target !== canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return null
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
    scene.updateMatrixWorld(true)
    camera.updateMatrixWorld(true)
    raycaster.setFromCamera(pointer, camera)
    const nearest = raycaster.intersectObjects([...unitMeshes.values()])[0]
    return pickTarget(current.units, nearest?.object.userData.uid as string | undefined)
  }
  const setHovered = (uid: string | null) => {
    if (hoveredUid === uid) return
    hoveredUid = uid
    canvas.style.cursor = uid ? 'crosshair' : ''
    invalidate()
  }
  const onHover = (event: PointerEvent) => setHovered(targetAt(event))
  const onLeave = () => setHovered(null)
  const onPointer = (event: PointerEvent) => {
    const uid = targetAt(event)
    if (uid) onPick(uid)
  }
  const arenaElement = canvas.parentElement
  const update = (presentation: ScenePresentation) => {
    const tierChanged = current?.lowQuality !== presentation.lowQuality
    current = presentation
    if (hoveredUid && !pickTarget(presentation.units, hoveredUid)) setHovered(null)
    if (tierChanged) resize()
    const { arena, effectsOn, units, actorUid, participantUids, targetUids } = presentation
    updateSummon(presentation.effectsOn && !presentation.reducedMotion && !presentation.lowQuality ? presentation.summonArt ?? null : null)
    setArena(arena)
    keyLight.intensity = effectsOn ? 1.4 : 0.7
    scene.fog = effectsOn ? new Fog(arena.fog.color, arena.fog.near, arena.fog.far) : null
    const seen = new Set<string>()
    let shadowCount = 0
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
      if (unit.alive && shadowCount < 9) {
        shadowMatrix.makeTranslation(x, -1.24, z)
        shadows.setMatrixAt(shadowCount++, shadowMatrix)
      }
      mesh.quaternion.copy(camera.quaternion)
      const oldUrl = unitUrls.get(unit.uid)
      if (oldUrl !== unit.artUrl) {
        if (oldUrl) releaseTexture(oldUrl)
        if (unit.artUrl) {
          unitUrls.set(unit.uid, unit.artUrl)
          mesh.material.map = acquireTexture(unit.artUrl)
          mesh.geometry = mesh.material.map ? billboardGeometry : unitGeometry
        } else {
          unitUrls.delete(unit.uid)
          mesh.material.map = null
          mesh.geometry = unitGeometry
        }
        mesh.material.needsUpdate = true
      }
      const image = mesh.material.map?.image as { width?: number; height?: number } | undefined
      const ratio = image?.width && image?.height ? image.width / image.height : 0.7
      const hasArt = Boolean(mesh.material.map)
      mesh.scale.set(hasArt ? Math.min(1.7, Math.max(0.5, ratio * 1.25)) : 1, hasArt ? 1.25 : 1, 1)
      mesh.material.color.set(hasArt ? '#ffffff' : unit.accent || '#aaa')
      mesh.material.emissive.set(unit.uid === actorUid || participantUids?.includes(unit.uid) || targetUids.includes(unit.uid) ? '#444444' : '#000000')
      mesh.material.opacity = unit.alive ? 0.8 : 0.2
      mesh.material.transparent = true
      mesh.material.alphaTest = hasArt ? 0.08 : 0
      mesh.material.side = DoubleSide
      mesh.rotation.z = unit.down ? -Math.PI / 3 : 0
      mesh.userData = { uid: unit.uid, targetable: unit.targetable, down: unit.down }
    }
    shadows.count = shadowCount
    shadows.instanceMatrix.needsUpdate = true
    for (const [uid, mesh] of unitMeshes) {
      if (seen.has(uid)) continue
      scene.remove(mesh)
      mesh.material.dispose()
      const url = unitUrls.get(uid)
      if (url) releaseTexture(url)
      unitUrls.delete(uid)
      unitMeshes.delete(uid)
    }
    invalidate()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  canvas.addEventListener('pointerup', onPointer)
  arenaElement?.addEventListener('pointermove', onHover)
  arenaElement?.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('webglcontextlost', onLost)
  canvas.addEventListener('webglcontextrestored', onRestored)
  document.addEventListener('visibilitychange', onVisibility)
  resize()

  return { update, dispose: () => {
    disposed = true
    if (lossTimer !== undefined) window.clearTimeout(lossTimer)
    if (frame) cancelAnimationFrame(frame)
    observer.disconnect()
    canvas.removeEventListener('pointerup', onPointer)
    arenaElement?.removeEventListener('pointermove', onHover)
    arenaElement?.removeEventListener('pointerleave', onLeave)
    canvas.removeEventListener('webglcontextlost', onLost)
    canvas.removeEventListener('webglcontextrestored', onRestored)
    document.removeEventListener('visibilitychange', onVisibility)
    clearArenaProps()
    for (const mesh of unitMeshes.values()) mesh.material.dispose()
    for (const { texture } of textures.values()) texture.dispose()
    textures.clear()
    unitGeometry.dispose()
    billboardGeometry.dispose()
    geometry.dispose()
    material.dispose()
    summonTexture?.dispose()
    apparition.material.dispose()
    effectGeometry.dispose()
    effectMaterial.dispose()
    shadowGeometry.dispose()
    shadowMaterial.dispose()
    shadows.dispose()
    post.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  } }
}
