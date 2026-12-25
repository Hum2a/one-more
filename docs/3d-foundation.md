# 3D scene foundation

The optional `renderer3d` flag (or `?renderer=3d`) loads a vanilla three.js canvas behind the existing battle arena controls. `?renderer=2d` forces the original path. The flag defaults off. This is a foundation scene, not a replacement for the 2D presentation; unit art, targeting, HUD, and battle rules remain in the DOM until #79 and #80 provide the shared presentation bridge and billboards.

`BattleScene3D` lazy-loads its controller, which owns the WebGL renderer and scene resources. ResizeObserver updates the camera and framebuffer with a DPR cap of 2. The canvas draws once on mount or resize, and after returning from a hidden tab; it has no idle render loop. Context loss pauses rendering; restoration redraws. Renderer creation failure removes the canvas and leaves the playable DOM arena intact. Unmount disconnects listeners, cancels a pending frame, disposes geometry, material, renderer, and context.

## Manual lifecycle check

1. Open `/?perf=42&renderer=3d` and confirm the canvas appears behind playable arena controls. Check `dist/assets/sceneController-*.js` loads only for this route.
2. Repeat with `?renderer=2d`; confirm no `sceneController` request.
3. Enter and leave battle ten times while observing the Performance memory panel. At idle, confirm no animation frames are scheduled by the scene controller. Resize from 390px portrait to desktop width and back.
4. In DevTools, trigger WebGL context loss and restoration. The battle menus remain playable; the canvas redraws when restored.

The generic plane is original geometry. No package assets enter this module yet. #79 will connect state and picking; #80 will add package stills and neutral empty-frame billboards. Performance and parity budgets are tracked in #88.
