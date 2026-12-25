# ADR 0004 — 3D renderer stack: lazy vanilla three.js over React Three Fiber, Babylon.js, and WebGPU-first

## Status

Proposed (records the architectural decision for `#77`; numbered `0004` because `0001`–`0003` already exist in `docs/adr/`, whereas `#77` originally named `docs/adr/0001-3d-renderer.md`). Follows ADR 0002's `renderer3d` feature flag (`false` by default in `src/lib/flags.ts`).

This ADR settles the 3D stack and module boundaries to unblock `#78`–`#80`. The throwaway spike benchmark (exact lazy-chunk gzip delta and `#51` harness FPS on reference devices) has **not** been run yet and remains required on a branch-only spike before closing `#77` (see [Pending spike benchmark](#pending-spike-benchmark-not-yet-measured)).

## Context

`one-more` is built with React (`^19.3.1`), `react-dom` (`^19.3.1`), TypeScript (`~7.0.2`), Vite (`^8.4.0`), Vitest (`^5.1.2`), and Playwright (`^1.66.0`). Its turn-based battle simulation lives in a pure, framework-free deterministic engine (`src/engine/`, isolated from React and DOM APIs per ADR 0001 and gated by v8 coverage thresholds in `vite.config.ts`).

The existing 2D battle screen (`src/screens/battle/`) already operates under tight performance and bundle budgets documented in `docs/performance.md` (`#51`):

- **First-load JS (gzip):** `94.7 KB` measured (`310 KB` raw) vs `<= 200 KB` target.
- **First-load CSS (gzip):** `6.3 KB` measured (`26 KB` raw).
- **Frame time, p95:** `16.8 ms` measured on the headless Chromium proxy vs `<= 16.7 ms` target (`60 fps` mid-range phone).
- **Input to next paint, p95:** `31 ms` measured vs `< 100 ms` target.

Before implementing the lazy 3D scene foundation (`#78`), engine-event presentation bridge and target picking (`#79`), billboarded package art (`#80`), camera rigs (`#81`, `#82`), and arenas (`#83`), we must choose the 3D rendering stack deliberately so that:

1. **2D-only users pay zero cost:** no 3D library bytes in the initial bundle and no runtime overhead when `renderer3d` is off.
2. **React 19 stays decoupled from 3D internals:** the battle engine (`src/engine/`) and 2D HUD (`CommandMenu`, `HoldupPanel`, `BattleLog`) remain unchanged and share one selection/event contract.
3. **Mobile performance, testability, and asset guardrails** (`@hum2a/persona5-assets` into gitignored `public/p5/`, enforced by `scripts/check-no-assets.mjs`) hold from the first commit.

## Options considered

Four candidate stacks were evaluated across the six criteria required by `#77`:

| Criterion | Vanilla `three.js` | `react-three-fiber` + `drei` | `Babylon.js` | WebGPU-first (`three/webgpu` / raw WebGPU) |
| --- | --- | --- | --- | --- |
| **Bundle size & code-splitting** | Smallest tree-shakeable WebGL core via a single lazy `import()` chunk | Adds `three` + `react-reconciler` + R3F/drei runtime overhead | Heavier baseline engine chunk even with ES6 tree-shaking | Raw WebGPU is tiny but needs custom loaders/passes; `three/webgpu` is heavier than WebGL `three` |
| **React 19 compatibility** | Framework-agnostic (`<canvas>` ref only); immune to React major/minor churn | Coupled to `react-reconciler` (`@react-three/fiber` v9+ / `drei` v10+); tracks `react@^19.3.1` tightly | Framework-agnostic imperative API (unless wrapped) | Framework-agnostic imperative API |
| **Mobile performance** | Direct control over DPR clamp, render-on-demand, draw calls, and `dispose()` | Supports `frameloop="demand"`, but reconciler diffing and `drei` helpers add indirection | Capable hardware scaling, heavier default scene/observable overhead | Lowest driver overhead where supported, but uneven mobile WebGPU + fallback complexity |
| **Post-processing ecosystem** | Mature `three/examples/jsm/postprocessing` and `pmndrs/postprocessing` + custom GLSL shaders | `@react-three/postprocessing` wraps `pmndrs/postprocessing` behind React bindings | Built-in `DefaultRenderingPipeline` and Node Material | Evolving TSL ecosystem (`three/webgpu`) or custom WGSL passes from scratch |
| **glTF / KTX2 loading** | Tree-shaken `GLTFLoader` + `KTX2Loader` (Basis WASM) imported only when `#83`/`#87` need them | `useGLTF`/`useKTX2` wrap `three` loaders with Suspense caching, harder to tie to `#53` budgets | `@babylonjs/loaders` glTF 2.0 + KTX2 (separate heavy plugin) | No built-in loaders in raw WebGPU; `three/webgpu` reuses JSM loaders |
| **Testability** | Pure bridge/picking math tested in Vitest without WebGL; canvas lifecycle tested in Playwright | Scene tests require R3F reconciler mocks or `@react-three/test-renderer` | `NullEngine` aids headless unit tests, but pulls Babylon surface into tests | Weakest headless CI / Playwright WebGPU support without specialised GPU flags |

### Option notes

1. **Vanilla `three.js`**
   - **Pros:** Imperative scene graph fits naturally with `#52`'s event-queue timeline and `#79`'s engine-event bridge. Zero React reconciler coupling means `react@^19.3.1` and `typescript@~7.0.2` upgrades never stall on third-party reconciler releases. JSM loaders (`GLTFLoader`, `KTX2Loader`) and post-processing passes are opt-in per ticket, keeping the `#78`–`#80` billboard renderer minimal.
   - **Cons:** Requires writing a small imperative lifecycle wrapper (mount, `ResizeObserver`, DPR cap, visibility pause, `webglcontextlost` / `webglcontextrestored`, and explicit `dispose()` traversal) in `#78`.

2. **`react-three-fiber` (`@react-three/fiber`) + `@react-three/drei`**
   - **Pros:** Declarative JSX scene composition and ergonomic helpers (`Billboard`, `OrbitControls`, `useGLTF`).
   - **Cons:** Binds the 3D scene to a custom `react-reconciler` version that must stay lock-stepped with React 19 (`^19.3.1`), enlarges the lazy chunk with reconciler/state dependencies (`zustand`, `suspend-react`, `its-fine`, `drei`), complicates direct imperative animation timelines (`#52`) and explicit `#80`/`#88` texture-budget disposal, and requires reconciler-specific test harnesses.

3. **`Babylon.js`**
   - **Pros:** Complete all-in-one engine with `NullEngine` for headless Node testing, built-in glTF/KTX2 pipeline, and inspector tooling.
   - **Cons:** Larger baseline footprint and scene abstraction surface than needed when `#80` renders 2D package stills as billboarded quads over stylized arenas (`#83`), and introduces a second asset/shader mental model with fewer lightweight tree-shaking seams for a small React SPA.

4. **WebGPU-first (`three/webgpu` / `WebGPURenderer`, `TypeGPU`, or raw WebGPU)**
   - **Pros:** Modern compute/render pipeline and lower CPU driver overhead on desktop/flagship devices.
   - **Cons:** Mobile browser coverage (especially older iOS/Android WebView/Safari versions) and headless CI Chromium (`playwright` on `ubuntu-latest`) still require a WebGL 2 fallback path anyway. Authoring custom WGSL pipelines (raw WebGPU) or tracking `three/webgpu` TSL API churn adds risk before the first playable 3D battle (`#78`–`#80`).

## Decision

**Choose vanilla `three.js`**, loaded strictly via a lazy dynamic `import()` chunk so 2D-only users download zero 3D bytes.

### Rejected alternatives

- **`react-three-fiber` + `drei`:** Rejected due to React 19 reconciler coupling, extra wrapper bundle size, and friction with imperative animation queues and explicit texture-budget disposal.
- **`Babylon.js`:** Rejected due to heavier baseline bundle and engine surface than required for a billboard-and-arena battle stage.
- **WebGPU-first:** Rejected because mobile/headless CI support still requires WebGL 2 parity; vanilla `three.js` keeps an optional migration path to `WebGPURenderer` later without changing the React or engine bridge.

### Architecture & boundary contract (unblocks `#78`–`#80`)

1. **Zero-byte 2D critical path & flag gating (`#78`):**
   - `renderer3d` in `src/lib/flags.ts` remains `false` by default (ADR 0002), with `?renderer=2d|3d` support in `#78`.
   - No static `import ... from 'three'` is permitted in `src/main.tsx`, `src/App.tsx`, `src/engine/`, or the 2D `src/screens/battle/` path.
   - `BattleScene3D` is loaded exclusively behind React `lazy()` / dynamic `import()`, so Vite places `three` and all 3D scene code into an async chunk never fetched during 2D play.

2. **React owns `<canvas>` ref; imperative `three.js` owns the scene (`#78`, `#79`):**
   - A thin React component renders `<canvas ref={canvasRef} />` behind/in place of the 2D arena while keeping the 2D HUD (`CommandMenu`, `HoldupPanel`, `BattleLog`) in React DOM for accessibility, keyboard/gamepad parity (`#67`, `#69`), and reduced-motion support.
   - On mount, the component dynamically imports the imperative `BattleScene3D` controller, binds `ResizeObserver`, `visibilitychange` pause, DPR clamping, and `webglcontextlost` / `webglcontextrestored` fallback (falling back cleanly to 2D with battle state intact if context recovery fails).

3. **Engine isolation & presentation bridge (`#79`):**
   - `src/engine/` must never import from `three` or the 3D module, and the 3D module must never import or mutate engine internals directly (enforced by lint/import rules in `#79`).
   - Battle updates flow one-way from the battle state container and `#52` event timeline into the 3D controller; pointer/raycast target picking translates 3D hits back into the exact target-selection state used by 2D mouse, touch, keyboard, and gamepad controls.

4. **Render-on-demand loop & explicit disposal (`#78`, `#80`):**
   - The `three.js` controller renders on demand (marking frames dirty during camera moves, billboard bob/parallax, or active timeline animations) and stops scheduling `requestAnimationFrame` when idle.
   - Unmounting disposes every `BufferGeometry`, `Material`, `Texture`, render target, and `WebGLRenderer` instance cleanly to pass repeated enter/exit leak checks.

5. **Minimal initial module surface (`#78`–`#80` vs `#83`/`#87`):**
   - `#78`–`#80` import only core `three` primitives (`WebGLRenderer`, `PerspectiveCamera`, `Scene`, basic lights, plane/quad geometry, `ShaderMaterial` for original cel/rim/outline/contact-shadow effects).
   - `GLTFLoader` and `KTX2Loader` (with self-hosted Basis Universal transcoder files, never CDN-fetched at runtime) remain deferred until `#83`/`#87` introduce 3D arena meshes or compressed textures.

## Guardrails & asset compliance

- **No assets committed:** `npm run check:assets` (`scripts/check-no-assets.mjs`) fails CI if any image outside `public/icons/` and `e2e/desktop.spec.ts-snapshots/`, any model/archive (`.glb`, `.gltf`, `.fbx`, `.zip`), any audio file, or anything under `public/p5/**` or `.p5-cache/**` is tracked or staged.
- **Strict asset provenance:** The 3D renderer strictly consumes `@hum2a/persona5-assets` extracted at build time into gitignored `public/p5/` (`scripts/p5-assets.mjs`), or original generic geometry, procedural shaders, and synthesis.
- **Keyless / empty-frame parity:** In keyless builds (`--allow-missing` in CI and fork PRs), billboarded unit quads (`#80`) render the same neutral empty-frame fallback as the 2D arena — never drawn, traced, or recreated characters, and never printed licence keys.

## Foundation spike measurements (headless proxy, partial #77 evidence)

A keyless production build of the #78 foundation branch (`0f723f3`) was measured in headless Chromium at 390×844. Its canvas renders one original lit plane behind the existing DOM arena. It does **not** render a package still because no licence key was available, and it is not the complete #77 reference-device spike.

| Metric | Observed |
| --- | --- |
| Initial `index` JS | 461.81 kB raw / 140.02 kB gzip |
| Lazy `BattleScene3D` wrapper | 0.51 kB raw / 0.36 kB gzip |
| Lazy `sceneController` + three.js | 537.75 kB raw / 132.82 kB gzip |
| Scene chunk requests with `?renderer=2d` | 0 |
| Scene chunk requests with `?renderer=3d` | 1; WebGL2 context created |
| Idle rAF, 2D (5 s) | 295 samples, 16.9 ms mean, 16.7 ms p95 |
| Idle rAF, 3D (5 s) | 297 samples, 16.8 ms mean, 16.7 ms p95 |

The rAF figures are browser frame pacing, not GPU time or a phone FPS result. They cannot establish the #88 mobile budget. The initial JS comparison to the ADR's old 94.7 kB baseline is invalid because `main` has gained unrelated features since that measurement. The split is verified by actual network requests; the 3D chunk is not fetched in the 2D route. The #78 scene has no idle animation loop; the measurement's rAF probe itself runs continuously.

## Pending spike benchmark (not yet measured)

To avoid fabricating performance data, this ADR records **no estimated or synthetic benchmark numbers**. The architectural decision above is settled, but `#77`'s branch-only throwaway spike still needs to run and record:

1. **Exact gzip bundle delta:** Build output from Vite (`npm run build` / keyless CI build) confirming `+0 KB` added to the `94.7 KB` gzipped 2D first-load JS chunk (`docs/performance.md`) and measuring the exact raw and gzipped byte size of the lazy `three.js` chunk.
2. **FPS and heap on reference devices (`#51` harness):** A branch-only spike (not merged to `main`) rendering a billboarded package still on a lit plane in the lazy `<canvas>`, measured via `npm run perf` (`scripts/perf.mjs`, headless Chromium 430×932 proxy) and a reference phone/desktop check for FPS, p95 frame time, and JS heap.
3. **Mount/unmount disposal check:** Confirming `renderer.info.memory` and heap remain flat across repeated mount/unmount cycles.

## Open risks & mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Eager `import 'three'` or barrel re-export leaks into 2D bundle | Inflates initial JS past `94.7 KB` baseline toward `200 KB` budget | Keep `three` behind a single dynamic `import()` inside `<BattleScene3D>`; verify chunk graph in Vite bundle report during the `#77` spike and `#78` PR |
| High mobile DPR + post-processing fill-rate drops below 60 fps | Frame time exceeds `16.7 ms` on mid-range phones | Clamp DPR (e.g. `<= 2`, adjustable by quality preset), render on demand when idle, and start `#80` with single-pass custom billboard/outline shaders before adding multi-pass `EffectComposer` |
| WebGL context loss on mobile tab switch or memory pressure | Blank battle canvas mid-match | Listen for `webglcontextlost` / `webglcontextrestored` (`#78`), pause loop cleanly, and fall back to 2D battle view without losing engine state |
| Basis/KTX2 WASM transcoder placement under Worker CSP/static hosting | Broken compressed texture loads in `#83`/`#87` | Self-host transcoder assets under `public/` (non-licensed engine tooling) when `#83`/`#87` add `KTX2Loader`; keep `#78`–`#80` free of WASM transcoders |
| Imperative controller drifts from React HUD state | Desynced target highlights or stale animations | Drive both 2D and 3D views from the shared presentation contract (`#79`, `#88`) and test projection/selection state in Vitest |

## Consequences

- **Unblocks `#78` (`[3D 02]`):** `<BattleScene3D>` can be designed around a lazy dynamic-import React `<canvas>` shell, render-on-demand loop, DPR cap, and `dispose()` lifecycle.
- **Unblocks `#79` (`[3D 03]`):** The engine-event bridge and raycast picking adapter can target imperative `three.js` directly without React reconciler constraints.
- **Unblocks `#80` (`[3D 04]`):** Billboarded `public/p5/` quads and original cel/outline/contact-shadow shaders can be authored as vanilla `three.js` materials and geometries.
- **Follow-up to close `#77`:** Run the throwaway branch-only spike with `npm run perf` and Vite bundle reporting, then append the measured gzip delta and FPS numbers to this ADR (or link the spike measurement run) before closing `#77`.
