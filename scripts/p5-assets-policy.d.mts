export function artPullPlan(opts: {
  hasKey: boolean
  allowMissing: boolean
  ci: boolean
  required: boolean
}): 'pull' | 'empty' | 'fail'
