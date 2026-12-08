import { expect, test } from '@playwright/test'
import { bestView, cascadeTotal, runningTotals } from './score'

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
