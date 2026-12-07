/**
 * Row-push fill meter: the pure helper (no browser page) and the live
 * meter and full-strip warning through the test API.
 */
import { expect, test } from '@playwright/test'
import { isPushWarning, PIP_COUNT, pipMeter } from '../../lib/dropchain/pips'
import { openGame, playDrops } from './dropchainHelpers'

// Distinct columns keep the board from filling up in a few drops.
const COLUMNS = [0, 1, 2, 3, 4, 5, 6]

const pips = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.pips())

test.describe('pipMeter', () => {
  test('has seven boxes', () => {
    expect(PIP_COUNT).toBe(7)
  })

  test('is empty before the first link', () => {
    expect(pipMeter(0)).toEqual({ filled: 0, total: 7, full: false })
  })

  test('link 1 fills one box', () => {
    expect(pipMeter(1)).toEqual({ filled: 1, total: 7, full: false })
  })

  test('link 7 fills all seven: full', () => {
    expect(pipMeter(7)).toEqual({ filled: 7, total: 7, full: true })
  })

  test('link 8 starts the next cycle at one box', () => {
    expect(pipMeter(8)).toEqual({ filled: 1, total: 7, full: false })
  })

  test('link 14 is full again', () => {
    expect(pipMeter(14)).toEqual({ filled: 7, total: 7, full: true })
  })

  test('every cycle has seven boxes, the first included', () => {
    for (let n = 0; n <= 30; n++) expect(pipMeter(n).total).toBe(7)
  })

  test('is full once per cycle, on every seventh link', () => {
    const fullAt = []
    for (let n = 0; n <= 30; n++) if (pipMeter(n).full) fullAt.push(n)
    expect(fullAt).toEqual([7, 14, 21, 28])
  })

  test('is empty once the push has happened', () => {
    expect(pipMeter(7, true)).toEqual({ filled: 0, total: 7, full: false })
    expect(pipMeter(5, true)).toEqual({ filled: 5, total: 7, full: false })
  })

  test('warns only on a full meter', () => {
    expect([pipMeter(6), pipMeter(7), pipMeter(8)].map(isPushWarning)).toEqual([
      false,
      true,
      false,
    ])
  })
})

test.describe('pips in the game', () => {
  test('are empty before the first link, then show 1 of 7', async ({
    page,
  }) => {
    await openGame(page)
    expect(await pips(page)).toEqual({ filled: 0, total: 7, warnings: 0 })
    await page.evaluate(() => window.__DROPCHAIN__?.act('start'))
    // The staged link is hidden and the meter empty during the start beat.
    expect(await pips(page)).toEqual({ filled: 0, total: 7, warnings: 0 })
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === true)
    expect(await pips(page)).toEqual({ filled: 1, total: 7, warnings: 0 })
  })

  test('fill one box per landed drop, with no warning yet', async ({
    page,
  }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 5))
    expect(await pips(page)).toEqual({ filled: 6, total: 7, warnings: 0 })
  })

  test('show 7 of 7 and warn before the push, then reset', async ({ page }) => {
    await openGame(page)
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

  test('the next cycle has 7 boxes, starting on the next link', async ({
    page,
  }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 7))
    expect(await pips(page)).toEqual({ filled: 1, total: 7, warnings: 1 })
  })
})
