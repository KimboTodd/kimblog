/**
 * Cascade pacing (pure module, no browser page; runs in the Playwright runner).
 */
import { expect, test } from '@playwright/test'
import {
  cascadeDuration,
  scaleTiming,
  TIMING,
} from '../../game/dropchain/timing'

test.describe('cascade pacing', () => {
  test('a longer cascade takes longer, so momentum builds', () => {
    const t = scaleTiming(1)
    const totals = [1, 2, 3, 4, 5, 6].map(n => cascadeDuration(t, n))
    for (let i = 1; i < totals.length; i++) {
      expect(totals[i], `beats ${i + 1}`).toBeGreaterThan(totals[i - 1])
    }
  })

  test('each extra beat adds at least the beat floor', () => {
    const t = scaleTiming(1)
    const extra = cascadeDuration(t, 8) - cascadeDuration(t, 7)
    expect(extra).toBeGreaterThanOrEqual(TIMING.stepPeriodMin)
  })

  test('a scaled-down run keeps the same shape, only shorter', () => {
    const full = scaleTiming(1)
    const quick = scaleTiming(0.1)
    expect(cascadeDuration(quick, 5)).toBeCloseTo(
      cascadeDuration(full, 5) * 0.1,
    )
  })
})
