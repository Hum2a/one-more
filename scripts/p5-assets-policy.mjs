/**
 * Decide whether the art pull downloads, writes an empty index, or fails.
 * Production and CI builds must not ship without licensed art. Local dev
 * (`--allow-missing`) and a non-CI build keep going so unit tests and
 * `npm run dev` work without the licence key.
 *
 * @param {{ hasKey: boolean, allowMissing: boolean, ci: boolean, required: boolean }} opts
 * @returns {'pull' | 'empty' | 'fail'}
 */
export function artPullPlan({ hasKey, allowMissing, ci, required }) {
  if (hasKey) return 'pull'
  if (required || (ci && !allowMissing)) return 'fail'
  return 'empty'
}

/** @param {NodeJS.ProcessEnv} env @param {string[]} argv */
export function artPullPlanFromEnv(env, argv) {
  const requiredFlag = (env.P5_ASSETS_REQUIRED ?? '').trim().toLowerCase()
  return artPullPlan({
    hasKey: Boolean(env.P5_ASSETS_KEY?.trim()),
    allowMissing: argv.includes('--allow-missing'),
    ci: env.CI === 'true' || env.CI === '1',
    required: argv.includes('--required') || requiredFlag === '1' || requiredFlag === 'true' || requiredFlag === 'yes',
  })
}

export const MISSING_KEY_MESSAGE = [
  'persona5-assets: P5_ASSETS_KEY is not set, so this build cannot include licensed Persona 5 art.',
  'Production and CI builds refuse to continue without it.',
  'Set P5_ASSETS_KEY (the Deploy workflow repository secret, or a gitignored .env.local) and run again.',
  'Local development still runs without the key: npm run dev shows empty frames. Unit tests do not need the key.',
].join('\n')
