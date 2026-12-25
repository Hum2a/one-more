# Battle asset loading

Preview now decodes the current party's battle sprites, portraits, Persona stills, enemy stills and battle backdrop before enabling Begin. The queue has at most three simultaneous decodes; failed or absent licensed assets retain the neutral empty frame. A short in-memory URL set avoids decoding the same art twice in a session and holds no image elements or decoded bitmap references. No asset files are committed.

The service worker caches `/p5/` on demand, and its cache name includes the SHA-256 digest of the generated art index. A build with different indexed paths causes activation to remove the previous cache. The runtime cache holds at most 80 entries and 48 MiB; any single item over 8 MiB is excluded. Cache reads use the local response first, reducing repeat network fetches. Its memory budget tracks actual byte lengths stored in the cache. The shell cache stays separate.

Verification still needed for #53: throttled browser captures with licensed assets, next-wave preloading, a measured LCP/CLS comparison with #51, and integration coverage of service-worker eviction. This PR covers the preview battle roster and cache policy.
