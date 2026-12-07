import { expect, test } from '@playwright/test'
import {
  columnPoint,
  getMismatches,
  getPhase,
  getState,
  openGame,
  settle,
  setUpCascade,
  startButtonPoint,
} from './dropchainHelpers'

// Runs only in the `mobile` project (Pixel 7, touch); see playwright.config.ts.
test.describe('DropChain on a phone', () => {
  test('tap a column to aim, tap it again to drop', async ({ page }) => {
    await openGame(page)
    const start = await startButtonPoint(page)
    await settle(page, () => page.touchscreen.tap(start.x, start.y))
    expect(await getPhase(page)).toBe('playing')
    const first = await getState(page)
    expect(first?.active?.x).toBe(3)

    const column0 = await columnPoint(page, 0)
    await settle(page, () => page.touchscreen.tap(column0.x, column0.y))
    let state = await getState(page)
    expect(state?.active?.x).toBe(0)
    expect(state?.linksDropped).toBe(1)

    await settle(page, () => page.touchscreen.tap(column0.x, column0.y))
    state = await getState(page)
    expect(state?.linksDropped).toBe(2)
    expect(state?.grid[7][0][0]).toBe(first?.active?.value)
    expect(await getMismatches(page)).toBe(0)
  })

  test('taps during a cascade: aim applies, same-column tap fast-forwards', async ({
    page,
  }) => {
    await setUpCascade(page)
    const before = await getState(page)
    const drop = await columnPoint(page, before?.active?.x ?? 0)
    await page.touchscreen.tap(drop.x, drop.y)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === false)
    const dropped = await getState(page)
    expect(dropped?.linksDropped).toBe((before?.linksDropped ?? 0) + 1)

    // A tap on another column aims the next link at once (not lost).
    const column1 = await columnPoint(page, 1)
    await page.touchscreen.tap(column1.x, column1.y)
    await page.waitForFunction(
      () => window.__DROPCHAIN__?.state()?.active?.x === 1,
    )
    expect(await page.evaluate(() => window.__DROPCHAIN__?.idle)).toBe(false)

    // Tapping it again fast-forwards; it does not queue a second drop.
    await page.touchscreen.tap(column1.x, column1.y)
    await page.waitForFunction(() => window.__DROPCHAIN__?.fastForwards === 1)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === true)
    const after = await getState(page)
    expect(after?.linksDropped).toBe(dropped?.linksDropped)
    expect(after?.active?.x).toBe(1)
    expect(await getMismatches(page)).toBe(0)
  })

  test('no horizontal scroll', async ({ page }) => {
    await openGame(page)
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth)
  })
})
