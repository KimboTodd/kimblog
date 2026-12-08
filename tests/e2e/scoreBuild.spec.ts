/**
 * Score build-up: the cascade's step points add up to a running total, the
 * HUD score counts up to the engine's score (pause holding it is in
 * pause.spec.ts).
 * Tests read `score()` from the test API instead of looking at pixels.
 */
import { expect, type Page, test } from '@playwright/test'
import { cascadeTotal, runningTotals } from '../../game/dropchain/score'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { CASCADE_SEED, openGame, setUpCascade } from './dropchainHelpers'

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

const score = (page: Page) => page.evaluate(() => window.__DROPCHAIN__?.score())

const engineScore = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.state()?.score)

test.describe('score build-up (live)', () => {
  test('the displayed score lands on the engine score, the sum of the step points', async ({
    page,
  }) => {
    await openGame(page, CASCADE_SEED)
    await setUpCascade(page)
    const before = (await engineScore(page)) ?? 0
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.2))
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.score().counting)
    await page.waitForFunction(
      () =>
        window.__DROPCHAIN__?.idle && !window.__DROPCHAIN__.score().counting,
    )
    const info = await score(page)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats() ?? [])
    // A row push starts a new cascade (combo restarts at 1): the readout
    // holds the last one; every step across the drop adds up to the score gained.
    const lastStart = beats.map(b => b.combo).lastIndexOf(1)
    const points = beats.slice(lastStart).map(b => b.points)
    expect(info?.counting).toBe(false)
    expect(info?.steps.length).toBeGreaterThanOrEqual(3)
    expect(info?.steps).toEqual(points)
    expect(info?.cascadeTotal).toBe(points.reduce((a, b) => a + b, 0))
    const gained = beats.reduce((n, b) => n + b.points, 0)
    expect(await engineScore(page)).toBe(before + gained)
    expect(info?.displayed).toBe(await engineScore(page))
    expect(info?.displayed).toBeGreaterThan(before)
  })
})
