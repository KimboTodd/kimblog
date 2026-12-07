/**
 * Pentatonic chain ladder: the pure beat-to-rate mapping, then a live
 * cascade climbing it (read through the test API, not heard).
 */
import { expect, test } from '@playwright/test'
import {
  LADDER_BASE_SEMITONES,
  LADDER_SEMITONES,
  LADDER_STEPS,
  ladderRate,
  ladderStep,
  MAX_RATE,
  MIN_RATE,
} from '../../game/dropchain/ladder'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { setUpCascade } from './dropchainHelpers'

test.describe('chain ladder (pure)', () => {
  test('beat 1 plays at the base, a fourth below the sample', () => {
    expect(LADDER_BASE_SEMITONES).toBe(-5)
    expect(ladderRate(1)).toBeCloseTo(2 ** (LADDER_BASE_SEMITONES / 12), 10)
    expect(ladderRate(1)).toBeLessThan(1)
  })

  test('the top rate is lower than the unshifted ladder (3.36x)', () => {
    expect(ladderRate(LADDER_STEPS)).toBeCloseTo(2 ** (16 / 12), 10)
    expect(ladderRate(LADDER_STEPS)).toBeLessThan(2 ** (21 / 12))
  })

  test('each beat is the next major-pentatonic step', () => {
    expect(LADDER_SEMITONES).toEqual([0, 2, 4, 7, 9, 12, 14, 16, 19, 21])
    LADDER_SEMITONES.forEach((semitones, i) => {
      expect(ladderRate(i + 1)).toBeCloseTo(
        2 ** ((LADDER_BASE_SEMITONES + semitones) / 12),
        10,
      )
    })
  })

  test('the 6th beat is an octave above beat 1', () => {
    expect(ladderRate(6) / ladderRate(1)).toBeCloseTo(2, 10)
  })

  test('rates climb for every step', () => {
    for (let beat = 2; beat <= LADDER_STEPS; beat++) {
      expect(ladderRate(beat)).toBeGreaterThan(ladderRate(beat - 1))
    }
  })

  test('past the top the last note holds', () => {
    const top = ladderRate(LADDER_STEPS)
    for (const beat of [LADDER_STEPS + 1, 15, 100]) {
      expect(ladderRate(beat)).toBe(top)
      expect(ladderStep(beat)).toBe(LADDER_STEPS - 1)
    }
  })

  test('odd beat numbers stay in range', () => {
    for (const beat of [0, -3, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const rate = ladderRate(beat)
      expect(rate, `beat ${beat}`).toBeGreaterThanOrEqual(MIN_RATE)
      expect(rate, `beat ${beat}`).toBeLessThanOrEqual(MAX_RATE)
    }
    expect(ladderRate(Number.NEGATIVE_INFINITY)).toBe(ladderRate(1))
  })

  test('the top rate is within bounds', () => {
    expect(ladderRate(LADDER_STEPS)).toBeLessThanOrEqual(MAX_RATE)
  })
})

test.describe('chain ladder in the game', () => {
  test('the last beat of a 5-beat cascade is on step 5', async ({ page }) => {
    await setUpCascade(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    const last = beats?.at(-1)
    expect(last?.combo).toBe(5)
    const ladder = await page.evaluate(() => window.__DROPCHAIN__?.ladder())
    expect(ladder?.beat).toBe(5)
    expect(ladder?.step).toBe(4)
    expect(ladder?.rate).toBeCloseTo(
      2 ** ((LADDER_BASE_SEMITONES + 9) / 12),
      10,
    )
  })
})
