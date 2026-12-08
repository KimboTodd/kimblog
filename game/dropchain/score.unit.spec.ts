import { expect, test } from '@playwright/test'
import { cascadeTotal, runningTotals } from './score'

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
