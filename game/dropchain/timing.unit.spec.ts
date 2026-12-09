/**
 * Cascade pacing (pure module, no browser page; runs in the Playwright runner).
 */
import { expect, test } from '@playwright/test'
import {
  cascadeDuration,
  fallDuration,
  hitStop,
  powerDuration,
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

  test('a round reads resolve, fall, breathe: the breath is the longest gap and the fall follows the break at once', () => {
    const t = scaleTiming(1)
    const resolve = t.glow + hitStop(t, 1)
    expect(t.settle).toBeGreaterThan(resolve)
    expect(t.settle).toBeGreaterThan(t.break)
    expect(t.settle).toBeGreaterThanOrEqual(300)
    expect(t.settle).toBeLessThanOrEqual(350)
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
      breakAt + t.break + fallDuration(t, 1) + t.settle,
    )
    expect(cascadeDuration(t, 1, false)).toBe(breakAt + t.break)
  })
})

test.describe('score reward pacing', () => {
  const t = scaleTiming(1)

  test('a pop is held fully visible before it fades, and the fade is not instant', () => {
    expect(t.popHold).toBeGreaterThanOrEqual(1000)
    expect(t.scorePop - t.popHold).toBeGreaterThanOrEqual(500)
  })

  test('the tally lingers about a second before its total flies', () => {
    expect(t.comboHold).toBeGreaterThanOrEqual(900)
    expect(t.comboHold).toBeLessThanOrEqual(1200)
  })

  test('a scaled-down run scales the holds too', () => {
    const quick = scaleTiming(0.1)
    expect(quick.popHold).toBeCloseTo(t.popHold * 0.1)
    expect(quick.comboHold).toBeCloseTo(t.comboHold * 0.1)
  })
})

test.describe('power step pacing', () => {
  const t = scaleTiming(1)

  test('without a fall a power step is just its effect', () => {
    expect(powerDuration(t, 'blast')).toBe(t.blast)
    expect(powerDuration(t, 'strike')).toBe(t.strike)
    expect(powerDuration(t, 'scramble')).toBe(t.scramble)
  })

  test('a fall adds the gravity time and the settle pause', () => {
    expect(powerDuration(t, 'strike', 3)).toBe(
      t.strike + fallDuration(t, 3) + t.settle,
    )
  })

  test('a longer fall takes longer', () => {
    expect(powerDuration(t, 'blast', 4)).toBeGreaterThan(
      powerDuration(t, 'blast', 1),
    )
  })

  test('a scaled-down run keeps the same shape, only shorter', () => {
    expect(powerDuration(scaleTiming(0.1), 'blast', 2)).toBeCloseTo(
      powerDuration(t, 'blast', 2) * 0.1,
    )
  })
})
