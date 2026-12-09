import { expect, test } from '@playwright/test'
import { bestView, cascadeTotal, runningTotals, splitPoints } from './score'

test.describe('runningTotals (pure)', () => {
  test('is the sum so far after each step, in order', () => {
    expect(runningTotals([2, 3, 5])).toEqual([2, 5, 10])
  })

  test('is empty for no steps', () => {
    expect(runningTotals([])).toEqual([])
  })

  test('cascadeTotal is the last running total', () => {
    expect(cascadeTotal([2, 3, 5])).toBe(10)
    expect(cascadeTotal([])).toBe(0)
  })
})

test.describe('bestView', () => {
  test('stays BEST until the score passes the saved best', () => {
    expect(bestView(48_200, 48_200)).toEqual({ label: 'BEST', isNew: false })
    expect(bestView(48_201, 48_200)).toEqual({ label: 'NEW BEST', isNew: true })
  })

  test('a first game has no best to beat', () => {
    expect(bestView(120, 0)).toEqual({ label: 'BEST', isNew: false })
  })
})

test.describe('splitPoints (pure)', () => {
  test('shares are whole numbers that sum to the points', () => {
    for (const [points, n] of [
      [10, 2],
      [7, 3],
      [1, 4],
      [0, 3],
      [25, 5],
    ]) {
      const shares = splitPoints(points, n)
      expect(shares).toHaveLength(n)
      expect(shares.reduce((a, b) => a + b, 0)).toBe(points)
      expect(shares.every(s => Number.isInteger(s) && s >= 0)).toBe(true)
    }
  })

  test('an even split is even; a remainder goes to the earlier blocks', () => {
    expect(splitPoints(10, 2)).toEqual([5, 5])
    expect(splitPoints(7, 3)).toEqual([3, 2, 2])
  })

  test('fewer points than blocks leaves the later shares at 0', () => {
    expect(splitPoints(1, 3)).toEqual([1, 0, 0])
  })

  test('no blocks, no shares', () => {
    expect(splitPoints(5, 0)).toEqual([])
  })
})
