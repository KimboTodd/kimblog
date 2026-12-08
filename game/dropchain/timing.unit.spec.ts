/**
 * Cascade pacing (pure module, no browser page; runs in the Playwright runner).
 */
import { expect, test } from '@playwright/test'
import {
  cascadeDuration,
  fallDuration,
  hitStop,
  scaleTiming,
  TIMING,
} from './timing'

test.describe('cascade pacing', () => {
  test('a longer cascade takes longer, so momentum builds', () => {
    const t = scaleTiming(1)
    const totals = [1, 2, 3, 4, 5, 6].map(n => cascadeDuration(t, n))
    for (let i = 1; i < totals.length; i++) {
      expect(totals[i], `beats ${i + 1}`).toBeGreaterThan(totals[i - 1])
    }
  })

  test('every extra beat adds at least one beat period', () => {
    const t = scaleTiming(1)
    const extra = cascadeDuration(t, 8) - cascadeDuration(t, 7)
    expect(extra).toBeGreaterThanOrEqual(TIMING.stepPeriod)
  })

  test('a scaled-down run keeps the same shape, only shorter', () => {
    const full = scaleTiming(1)
    const quick = scaleTiming(0.1)
    expect(cascadeDuration(quick, 5)).toBeCloseTo(
      cascadeDuration(full, 5) * 0.1,
    )
  })

  test('a step with a fall waits for the board to settle; one without does not', () => {
    const t = scaleTiming(1)
    const breakAt = t.glow + hitStop(t, 1)
    expect(cascadeDuration(t, 1)).toBe(
      breakAt +
        Math.max(0, t.stepPeriod - t.gravity) +
        fallDuration(t, 1) +
        t.settle,
    )
    expect(cascadeDuration(t, 1, false)).toBe(breakAt + t.break)
  })
})
