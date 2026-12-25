# QoL and performance integration (December 25)

This code-only integration preserves the exact original commits from #157, #169, #176 (keyboard/gamepad/accessibility), #187 and #200 (disabled optional cloud saves), #154/#175 (timeline and scene transitions), #160 (quality tiers), #167 (art preload/cache) and #180 (render/touch improvements). The original authored histories remain ancestors; no main force push, migration, external account or asset activation.

Combined scene transitions honor both OS and saved in-app reduced motion; controller input observes the same inert transition gate as keyboard input. Accessibility preferences and adaptive quality no longer overwrite one another. Art preloading retains the real next-wave seed and bounded cache policy, alongside stable render callbacks. The full performance report retains All-Out and scene transition probes and explicit low-tier measurement. Cloud sync remains unavailable with no transport by default, even when code is included in a release.

## Unmet verification remains open

- #52 and #54: strict frame P95 ≤16.7ms was met in some historical headless proxies and missed at 16.8ms on repeats. No rounding or budget relaxation; no physical phone or actual licensed-art evidence. Keep acceptance open.
- #53: bounded cache/prefetch tests are code evidence, not licensed-art throttled LCP/CLS improvement evidence. Keep open.
- #56: adaptive quality has keyless headless low-tier proxy evidence, but not actual physical low-end hardware/phone or OS battery saver verification. Keep open.
- #68/#69: automated browser/axe and mapping checks do not replace human screen-reader or physical controller walkthroughs.
- #64: no real account provider, database, storage/export/deletion integration or live device data verification is enabled by this stack. That release remains separately gated.

The #55 input/render lab evidence was green on its exact branch (30.4ms input p95 and no long tasks on desktop Chromium); combined CI must be validated separately. None of the above verification gates is waived by merging the safe code foundations.
