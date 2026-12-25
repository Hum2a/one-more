# 3D lighting pass

The arena props now use three.js toon materials with hard edge outlines, lit by a directional key light and the arena's validated ambient colour. The battle Effects setting changes key light strength and toggles fog at runtime. The geometry and line resources are disposed when the arena switches or the scene unmounts.

This is a first lighting increment for #85. It has no multi-pass post stack, bloom, GPU timing, or Low-tier integration yet. Those require #56's quality contract and #88 device budgets. The scene uses only original primitive geometry and code materials.

## Screen-space finish
The optional single offscreen pass adds original five-pixel shadow halftone, edge vignette, restrained contrast grading, and four-neighbour highlight glow on hero/weakness shots. High and Auto use it with effects enabled; Low, effects-off and reduced motion bypass the render target and all pass work at runtime. Per-effect uniforms permit independent toggling; only the existing effects/quality preferences are user-facing. This adds one screen draw and a full-resolution colour/depth target; actual GPU frame time remains to be measured on the reference phone. No screenshot or device-pass claims from keyless cloud.
