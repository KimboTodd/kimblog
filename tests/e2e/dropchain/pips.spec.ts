/**
 * Row-push fill meter: the pure helper (no browser page) and the live
 * meter and full-strip warning through the test API.
 */
import { expect } from '@playwright/test'
import { isPushWarning, pipMeter } from '../../../lib/dropchain/pips'
import {
  playDrops,
  seedGame,
  shareGame,
  sharedTest as test,
} from './dropchainHelpers'

// Distinct columns keep the board from filling up in a few drops.
const COLUMNS = [0, 1, 2, 3, 4, 5, 6]

const pips = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.pips())

test.describe('pips in the game', () => {
  shareGame()

  test('show 7 of 7 and warn before the push, then reset', async ({ page }) => {
    await seedGame(page)
    await playDrops(page, COLUMNS.slice(0, 5))
    // Real speed for the last drop, so the full strip is on screen a while.
    await page.evaluate(() => {
      const api = window.__DROPCHAIN__
      if (!api) throw new Error('no test API')
      while ((api.state()?.active?.x ?? 5) < 5) api.act('right')
      api.setTimingScale(1)
      api.act('drop')
    })
    await expect
      .poll(() => pips(page), { intervals: [30] })
      .toEqual({ filled: 7, total: 7, warnings: 1 })
    await expect
      .poll(() => pips(page), { intervals: [30] })
      .toEqual({ filled: 0, total: 7, warnings: 1 })
  })
})
