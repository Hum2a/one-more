/**
 * Decide whether the art pull downloads, writes an empty index, or fails.
 * CI and P5_ASSETS_REQUIRED builds must not continue without licensed art.
 * Local dev (`--allow-missing`, including when CI is set) and a non-CI
 * build keep going so unit tests and `npm run dev` work without the key.
 *
 * @param {{ hasKey: boolean, allowMissing: boolean, ci: boolean, required: boolean }} opts
 * @returns {'pull' | 'empty' | 'fail'}
 */
export function artPullPlan({ hasKey, allowMissing, ci, required }) {
  if (hasKey) return 'pull'
  if (required || (ci && !allowMissing)) return 'fail'
  return 'empty'
}

/** @param {string | undefined} value */
export function envFlagOn(value) {
  const flag = (value ?? '').trim().toLowerCase()
  return flag === '1' || flag === 'true' || flag === 'yes'
}

/** @param {NodeJS.ProcessEnv} env @param {string[]} argv */
export function artPullPlanFromEnv(env, argv) {
  return artPullPlan({
    hasKey: Boolean(env.P5_ASSETS_KEY?.trim()),
    allowMissing: argv.includes('--allow-missing'),
    ci: envFlagOn(env.CI),
    required: argv.includes('--required') || envFlagOn(env.P5_ASSETS_REQUIRED),
  })
}

export const MISSING_KEY_MESSAGE = [
  'persona5-assets: P5_ASSETS_KEY is not set, so this build cannot include licensed Persona 5 art.',
  'This run stops because CI is set, or P5_ASSETS_REQUIRED is set, and --allow-missing was not passed.',
  'Set P5_ASSETS_KEY (the Deploy workflow repository secret, or a gitignored .env.local) and run again.',
  'npm run dev still runs without the key, including in CI, because it passes --allow-missing and shows empty frames. Unit tests do not need the key.',
].join('\n')
