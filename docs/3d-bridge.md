# 3D presentation bridge

The battle screen projects combatants and the current animation into `ScenePresentation`, a plain UI-owned snapshot. The 3D module imports no engine or session code. Its generic original boxes show position, down state, active actor and targets. Each update reuses existing GPU meshes and disposes removed ones. A raycast on an exposed part of the canvas maps a target hit back to `unitClick`, the same selection function used by DOM buttons. The original arena buttons remain above the canvas and continue to handle mouse, touch and keyboard input.

This is a bridge increment toward #79. The #52 timeline is not merged yet; animation events currently arrive through the existing `anim` projection. The 2D HUD and controls remain authoritative. Full 3D scene targeting and gamepad parity need integration once #52 and #69 are ready. #80 replaces neutral box markers with package still billboards when available.
