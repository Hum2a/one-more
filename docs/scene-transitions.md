# Scene lifecycle

`SceneManager` wraps the top-level screen. It observes the session's screen plus the battle's ended phase, which is treated as Results. It never remounts `SessionProvider` or changes engine state. The registry selects a diagonal wipe for Home → Preview, shutter for Preview → Battle, shatter for Battle → Results, and a fade for other routes. Theme colors come from the current theme. The overlay animates only opacity/transform, except the shatter/diagonal mask; no layout measurements are read.

For the 340 ms transition, the new screen is `inert` and `aria-hidden`, while the overlay blocks pointer input. At completion the manager focuses its main landmark and the live region announces the new screen. `prefers-reduced-motion` removes the transition and moves focus immediately. The `one-more:scene-enter` window event contains `{from,to,transition}` so a 3D scene can pre-warm before it becomes interactive. No 3D scene is mounted here.

Home and Results retain the inline shop for existing layouts and now also open a standalone Shop screen through the scene manager with a shutter transition. Back/Escape returns to the opening scene without altering battle/wallet state. Global keyboard commands respect the inert cover, including synthetic menu shortcuts. The frame-time target still needs a measured run in the #51 reference profile before #54 is closed.
