import { expect, test } from '@playwright/test'
import {
  columnPoint,
  getMismatches,
  getPhase,
  getState,
  openGame,
  settle,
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

  test('no horizontal scroll', async ({ page }) => {
    await openGame(page)
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth)
  })
})
