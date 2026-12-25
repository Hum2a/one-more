# Package art billboards

The 3D battle snapshot resolves each unit's existing curated sprite slot. A non-null package URL becomes a camera-facing textured plane; a missing slot stays a neutral coloured box. No artwork or models are committed. The existing 2D unit controls remain visible and playable while 3D presentation is in beta.

The scene controller shares textures by URL for units in the scene and releases them when a unit is removed or the scene unmounts. It preserves alpha and clamps quad aspect ratio from the loaded image dimensions. The plane is anchored at the generic ground height. Image load errors revert that unit to a neutral box.

This covers the runtime billboard path for #80. Reference-device texture memory, contact shadows, shader outlines, and package-backed visual QA remain pending. Keyless CI can verify only the neutral fallback; it cannot verify licensed art without the private build package.
