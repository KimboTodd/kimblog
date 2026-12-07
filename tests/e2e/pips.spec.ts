/**
 * Row-push countdown pips: the pure helper (no browser page) and the live
 * count and last-drop warning through the test API.
 */
import { expect, test } from '@playwright/test'
import { LINKS_PER_ROW_PUSH } from '../../lib/dropchain/engine'
import {
  dropsUntilPush,
  isPushWarning,
  PIP_COUNT,
} from '../../lib/dropchain/pips'
import { openGame, playDrops } from './dropchainHelpers'

// Distinct columns keep the board from filling up in a few drops.
const COLUMNS = [0, 1, 2, 3, 4, 5, 6]

const pips = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.pips())

test.describe('dropsUntilPush', () => {
  test('counts the opening link, so the first cycle is one shorter', () => {
    expect(dropsUntilPush(1)).toBe(LINKS_PER_ROW_PUSH - 1)
  })

  test('is 1 when the next drop reaches the push', () => {
    expect(dropsUntilPush(LINKS_PER_ROW_PUSH - 1)).toBe(1)
  })

  test('resets to a full row right after a push', () => {
    expect(dropsUntilPush(LINKS_PER_ROW_PUSH)).toBe(PIP_COUNT)
  })

  test('stays within 1..PIP_COUNT and falls by one per drop', () => {
    for (let n = 1; n < 40; n++) {
      const left = dropsUntilPush(n)
      expect(left, `linksDropped ${n}`).toBeGreaterThanOrEqual(1)
      expect(left, `linksDropped ${n}`).toBeLessThanOrEqual(PIP_COUNT)
      const after = dropsUntilPush(n + 1)
      expect(after, `linksDropped ${n}`).toBe(left === 1 ? PIP_COUNT : left - 1)
    }
  })

  test('warns only on the last pip', () => {
    expect([1, 2, 3, 7].map(isPushWarning)).toEqual([true, false, false, false])
  })
})

test.describe('pips in the game', () => {
  test('lose one pip per landed drop', async ({ page }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 2))
    expect((await pips(page))?.remaining).toBe(PIP_COUNT - 1 - 2)
  })

  test('warn once on the last pip, not before', async ({ page }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 4))
    expect(await pips(page)).toEqual({ remaining: 2, warnings: 0 })

    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 5))
    expect(await pips(page)).toEqual({ remaining: 1, warnings: 1 })
  })

  test('reset after the row push', async ({ page }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 6))
    expect(await pips(page)).toEqual({ remaining: PIP_COUNT, warnings: 1 })
  })
})
