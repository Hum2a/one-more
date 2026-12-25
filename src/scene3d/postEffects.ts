import { Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three'

export interface PostFlags { halftone: boolean; vignette: boolean; grade: boolean; bloom: boolean }
export function activePostFlags(effectsOn: boolean, low: boolean, reduced: boolean, impact: boolean): PostFlags {
  const enabled = effectsOn && !low && !reduced
  return { halftone: enabled, vignette: enabled, grade: enabled, bloom: enabled && impact }
}

/** One original screen-space shader; no image assets or permanently running passes. */
export function createPostEffects() {
  const target = new WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: false })
  const geometry = new PlaneGeometry(2, 2)
  const material = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: {
      sceneTexture: { value: target.texture }, pixelSize: { value: new Vector2(1, 1) },
      halftone: { value: 0 }, vignette: { value: 0 }, grade: { value: 0 }, bloom: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D sceneTexture;
      uniform vec2 pixelSize;
      uniform float halftone;
      uniform float vignette;
      uniform float grade;
      uniform float bloom;
      float lum(vec3 c) { return dot(c, vec3(.2126,.7152,.0722)); }
      void main() {
        vec4 original = texture2D(sceneTexture, vUv);
        vec3 c = original.rgb;
        float l = lum(c);
        // Screen-fixed ink dots primarily in mid-tone shadows.
        vec2 cell = fract(gl_FragCoord.xy / 5.0) - .5;
        float ink = 1.0 - smoothstep(.13, .23, length(cell));
        c *= 1.0 - .18 * ink * smoothstep(.12,.52,1.0-l) * halftone;
        vec2 edge = abs(vUv - .5) * 2.0;
        c *= 1.0 - .2 * smoothstep(.35,1.25,length(edge)) * vignette;
        c = mix(c, clamp((c - .5) * 1.09 + .5, 0.0, 1.0), grade * .45);
        if (bloom > 0.0) {
          vec3 nearby = (texture2D(sceneTexture, vUv+vec2(pixelSize.x,0.0)*2.0).rgb +
            texture2D(sceneTexture, vUv-vec2(pixelSize.x,0.0)*2.0).rgb +
            texture2D(sceneTexture, vUv+vec2(0.0,pixelSize.y)*2.0).rgb +
            texture2D(sceneTexture, vUv-vec2(0.0,pixelSize.y)*2.0).rgb) * .25;
          c += nearby * smoothstep(.75,.98,lum(nearby)) * .12;
        }
        gl_FragColor = vec4(c, original.a);
        #include <colorspace_fragment>
      }
    `,
  })
  const screen = new Scene()
  screen.add(new Mesh(geometry, material))
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const size = new Vector2()
  return {
    draw(renderer: WebGLRenderer, scene: Scene, sceneCamera: Camera, flags: PostFlags) {
      if (!Object.values(flags).some(Boolean)) { renderer.render(scene, sceneCamera); return }
      renderer.getDrawingBufferSize(size)
      if (target.width !== size.x || target.height !== size.y) {
        target.setSize(size.x, size.y)
        material.uniforms.pixelSize.value.set(1 / size.x, 1 / size.y)
      }
      for (const key of ['halftone', 'vignette', 'grade', 'bloom'] as const) material.uniforms[key].value = Number(flags[key])
      renderer.setRenderTarget(target)
      try { renderer.render(scene, sceneCamera) } finally { renderer.setRenderTarget(null) }
      renderer.render(screen, camera)
    },
    dispose() {
      target.dispose()
      geometry.dispose()
      material.dispose()
    },
  }
}
