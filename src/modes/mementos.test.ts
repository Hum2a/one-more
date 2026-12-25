import { describe, expect, it } from 'vitest'
import { createMementosRun, finishMementosFloor, generateMementosFloor } from './mementos'

describe('Mementos floor data', () => {
  it('repeats exactly for the same seed and depth', () => {
    expect(generateMementosFloor(42, 5)).toEqual(generateMementosFloor(42, 5))
    expect(generateMementosFloor(42, 5)).not.toEqual(generateMementosFloor(43, 5))
    expect(generateMementosFloor(42, 5).nodes.at(-1)?.kind).toBe('boss')
  })

  it('requires an offered relic and permits exit after a boss', () => {
    let run = createMementosRun(9)
    expect(() => finishMementosFloor(run, { won: true, exit: true })).toThrow()
    for (let i = 0; i < 4; i++) run = finishMementosFloor(run, { won: true })
    const choice = generateMementosFloor(run.seed, run.depth).relicChoices[0]
    expect(finishMementosFloor(run, { won: true, relicId: choice, exit: true })).toMatchObject({ phase: 'won', deepestCleared: 5, relics: [choice] })
    expect(finishMementosFloor(run, { won: false }).phase).toBe('lost')
  })
})
