export function artPullPlan(opts: {
  hasKey: boolean
  allowMissing: boolean
  ci: boolean
  required: boolean
}): 'pull' | 'empty' | 'fail'

export function envFlagOn(value: string | undefined): boolean

export function artPullPlanFromEnv(
  env: { CI?: string; P5_ASSETS_KEY?: string; P5_ASSETS_REQUIRED?: string },
  argv: readonly string[],
): 'pull' | 'empty' | 'fail'

export const MISSING_KEY_MESSAGE: string
