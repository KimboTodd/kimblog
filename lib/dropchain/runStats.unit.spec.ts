import { expect, test } from '@playwright/test'
import { type Bests, emptyBests, mergeBests } from './bests'
import type { EngineEvent } from './engine'
import { addDrop, bestLines, dropStats } from './runStats'

const bests = (over: Partial<Bests> = {}): Bests => ({
  ...emptyBests(),
  ...over,
})

test.describe('dropStats and addDrop', () => {
  const scored = (points: number, linksBroken: number): EngineEvent => ({
    type: 'scored',
    cells: [],
    chains: [],
    unlocked: [],
    linksBroken,
    points,
  })

  test('a drop with no scoring adds nothing', () => {
    expect(dropStats([{ type: 'rowPushed' }])).toEqual({ points: 0, chain: 0 })
  })

  test('sums the points of every step and takes the largest cascade', () => {
    const events = [
      scored(10, 2),
      scored(20, 5),
      { type: 'rowPushed' } as const,
    ]
    expect(dropStats(events)).toEqual({ points: 30, chain: 5 })
  })

  test('addDrop keeps the run maxima and the latest score and level', () => {
    const run = bests({ score: 50, longestChain: 6, bestDrop: 40, level: 2 })
    const next = addDrop(run, [scored(10, 2)], { score: 60, level: 2 })
    expect(next).toEqual({ score: 60, longestChain: 6, bestDrop: 40, level: 2 })
  })
})

test.describe('bestLines', () => {
  const lines = (prev: Partial<Bests>, run: Partial<Bests>) =>
    bestLines(bests(run), mergeBests(bests(prev), bests(run)))

  test('marks a first run as new best without a delta', () => {
    expect(lines({}, { score: 120 })[0]).toBe('SCORE           120  NEW BEST')
  })

  test('shows the gain over a previous best', () => {
    expect(lines({ score: 100 }, { score: 156 })[0]).toContain('NEW BEST (+56)')
  })

  test('shows the standing best when the run fell short', () => {
    expect(lines({ level: 4 }, { level: 2 })[3]).toBe(
      'LEVEL             2  BEST 4',
    )
  })
})
