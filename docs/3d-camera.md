# Default 3D battle camera

The camera is derived only from canvas aspect and formation size. Vertical FOV is 46°. The rig increases distance as horizontal FOV narrows on portrait displays, leaves at least 2.5 units of depth margin, and looks toward the centre of the party/enemy formation. Position is deterministic, with no idle sway. On resize the camera matrix and billboard facing update before the next on-demand frame.

`cameraRig.test.ts` projects the top and bottom of one to five enemies plus four allies into clip space at phone, square, desktop and ultrawide ratios. Every point must stay inside 93% of each axis. This is headless geometry evidence for #81; actual device visual checks, boss proportions, a debug inspector and motion tuning are still pending.
