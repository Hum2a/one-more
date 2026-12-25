# 3D lighting pass

The arena props now use three.js toon materials with hard edge outlines, lit by a directional key light and the arena's validated ambient colour. The battle Effects setting changes key light strength and toggles fog at runtime. The geometry and line resources are disposed when the arena switches or the scene unmounts.

This is a first lighting increment for #85. It has no multi-pass post stack, bloom, GPU timing, or Low-tier integration yet. Those require #56's quality contract and #88 device budgets. The scene uses only original primitive geometry and code materials.
