/**
 * Row-push fill meter wired to the screen: the live meter and full-strip
 * warning through the test API. The rules are in lib/dropchain/pips.unit.spec.ts.
 */
import { expect } from '@playwright/test'
import {
  ROW_PUSH_STAGE,
  seedGame,
  shareGame,
  stageAt,
  sharedTest as test,
} from './dropchainHelpers'

const pips = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.pips())

test.describe('pips in the game', () => {
  shareGame()

  test('show 7 of 7 and warn before the push, then reset', async ({ page }) => {
    await seedGame(page)
    await stageAt(page, ROW_PUSH_STAGE)
    // Real speed for the drop, so the full strip is on screen a while.
    await page.evaluate(() => {
      window.__DROPCHAIN__?.setTimingScale(1)
      window.__DROPCHAIN__?.act('drop')
    })
    await expect
      .poll(() => pips(page), { intervals: [30] })
      .toEqual({ filled: 7, total: 7, warnings: 1 })
    await expect
      .poll(() => pips(page), { intervals: [30] })
      .toEqual({ filled: 0, total: 7, warnings: 1 })
  })
})
