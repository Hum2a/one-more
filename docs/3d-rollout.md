# 3D rollout and budgets

3D remains opt-in through `renderer3d` or `?renderer=3d`; `?renderer=2d` forces the default DOM arena. The scene does not mount if WebGL2 is unavailable, context creation throws, or reported device memory is 2 GB or less. A renderer creation failure after that gate also removes the canvas while the 2D arena stays playable.

CI checks two keyless build chunks: initial JS at or below 200,000 gzip bytes and the lazy scene controller at or below 180,000 gzip bytes. The current local build measured 139,847 and 136,850 bytes respectively. These are build budgets only. Proposed runtime ceilings for #88 validation are 30 draw calls, 25,000 triangles, 64 MB textures and 16.7 ms p95 GPU frame time on a reference mid-range phone; no device measurement has been made yet.

## Parity and manual QA before default rollout

- Finish a seeded battle in 2D and 3D; verify matching engine state hashes and outcomes.
- Check mouse, touch, keyboard and gamepad targeting, inspect, Hold Up, All-Out, skip and speed.
- Repeat battle entry/exit and theme changes; inspect GPU geometry, texture counts and JS heap.
- Test portrait phone, landscape phone, tablet, desktop and ultrawide; include boss and wave fights.
- Force WebGL loss/restoration and no-WebGL2, 2 GB memory, reduced motion and reduced effects.
- Record device draw calls, triangles, texture memory, frame and input latency. Keep 2D as default until these pass.

#56's quality-tier branch is open separately. Integrating its DPR/post budgets should follow that PR; this branch does not duplicate its detection logic.

The post-stack and render-target allocation release on unmount. Explicit Low uses DPR 1, High/Auto retains cap 2; WebGL context loss has a two-second restoration window before keeping only the existing DOM arena. Runtime draw estimates include one additional high-tier screen pass and one instanced contact-shadow draw. Local final-stack gzip: initial 141,666 B and lazy controller 142,006 B, both below their existing limits. Browser binary is unavailable in the current cloud environment; hardware parity and measurements remain required before default rollout.
