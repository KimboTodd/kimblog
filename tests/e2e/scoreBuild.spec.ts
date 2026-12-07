/**
 * Score build-up: the cascade's step points add up to a running total, the
 * HUD score counts up to the engine's score, and pause freezes the count.
 * Tests read `score()` from the test API instead of looking at pixels.
 */
import { expect, type Page, test } from '@playwright/test'
import { cascadeTotal, runningTotals } from '../../game/dropchain/score'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import {
  CASCADE_PLAN,
  CASCADE_SEED,
  openGame,
  playDrops,
  setUpCascade,
} from './dropchainHelpers'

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

const frames = (page: Page, n: number) =>
  page.evaluate(
    count =>
      new Promise<void>(resolve => {
        const tick = (left: number) =>
          left === 0 ? resolve() : requestAnimationFrame(() => tick(left - 1))
        tick(count)
      }),
    n,
  )

test.describe('score build-up (live)', () => {
  test('the displayed score lands on the engine score after a cascade', async ({
    page,
  }) => {
    await openGame(page, CASCADE_SEED)
    await playDrops(page, CASCADE_PLAN)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const info = await score(page)
    expect(info?.counting).toBe(false)
    expect(info?.steps.length).toBeGreaterThanOrEqual(3)
    expect(info?.displayed).toBe(await engineScore(page))
  })

  test('the running total is the sum of the step points shown', async ({
    page,
  }) => {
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
    expect(info?.steps).toEqual(points)
    expect(info?.cascadeTotal).toBe(points.reduce((a, b) => a + b, 0))
    const gained = beats.reduce((n, b) => n + b.points, 0)
    expect(await engineScore(page)).toBe(before + gained)
    expect(info?.displayed).toBe(await engineScore(page))
    expect(info?.displayed).toBeGreaterThan(before)
  })

  test('pause during the count-up holds the display; resume completes it', async ({
    page,
  }) => {
    await setUpCascade(page)
    // Slow the replay so the count-up window is wide.
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(2))
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.score().counting)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused)
    const held = (await score(page))?.displayed
    await frames(page, 20)
    const after = await score(page)
    expect(after?.displayed).toBe(held)
    expect(after?.counting).toBe(true)

    // Resume with a tap on the cover (the page is "visible" again).
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => false,
      })
      window.__DROPCHAIN__?.act('left')
    })
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const done = await score(page)
    expect(done?.counting).toBe(false)
    expect(done?.displayed).toBe(await engineScore(page))
  })
})
