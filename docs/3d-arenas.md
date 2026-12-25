# 3D arena data

Each existing theme arena in `content/arenas.json` now has a validated `scene3d` field: sky and ground colours, fog range, ambient light, and at most 24 original primitive props (`pillar` or `panel`). The starter definitions all use an empty, flat void. The battle screen selects by theme and passes a plain arena snapshot to the lazy scene; switching scene IDs disposes old prop geometry and material before constructing replacements. Unmount also disposes them.

Colours must be six-digit hex values, fog range must increase, light intensity must be 0–5, and props must stay within 20 scene units of centre. Content validation runs during app load and build. #84 will populate the first themed sets; #88 will set device budgets and quality tiers. This framework does not select stages by encounter or boss yet.
