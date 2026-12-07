/**
 * Row-push fill meter: the pure helper (no browser page) and the live
 * meter and full-strip warning through the test API.
 */
import { expect, test } from '@playwright/test'
import {
  FIRST_CYCLE,
  isPushWarning,
  landedDrops,
  PIP_COUNT,
  pipMeter,
} from '../../lib/dropchain/pips'
import { openGame, playDrops } from './dropchainHelpers'

// Distinct columns keep the board from filling up in a few drops.
const COLUMNS = [0, 1, 2, 3, 4, 5, 6]

const pips = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.pips())

test.describe('pipMeter', () => {
  test('starts empty with a short first cycle', () => {
    expect(pipMeter(0)).toEqual({ filled: 0, total: FIRST_CYCLE, full: false })
  })

  test('first cycle is one slot shorter: the opening link counts', () => {
    expect(FIRST_CYCLE).toBe(PIP_COUNT - 1)
  })

  test('fills one slot per landed drop', () => {
    expect(pipMeter(1).filled).toBe(1)
    expect(pipMeter(FIRST_CYCLE - 1)).toEqual({
      filled: FIRST_CYCLE - 1,
      total: FIRST_CYCLE,
      full: false,
    })
  })

  test('is full when the first cycle completes', () => {
    expect(pipMeter(FIRST_CYCLE)).toEqual({
      filled: FIRST_CYCLE,
      total: FIRST_CYCLE,
      full: true,
    })
  })

  test('is empty again, with a full-length cycle, once pushed', () => {
    expect(pipMeter(FIRST_CYCLE, true)).toEqual({
      filled: 0,
      total: PIP_COUNT,
      full: false,
    })
  })

  test('later cycles take PIP_COUNT drops', () => {
    expect(pipMeter(FIRST_CYCLE + PIP_COUNT - 1)).toEqual({
      filled: PIP_COUNT - 1,
      total: PIP_COUNT,
      full: false,
    })
    expect(pipMeter(FIRST_CYCLE + PIP_COUNT)).toEqual({
      filled: PIP_COUNT,
      total: PIP_COUNT,
      full: true,
    })
  })

  test('is full once per cycle, on the drop that fills the last slot', () => {
    const fullAt = []
    for (let n = 0; n <= 30; n++) if (pipMeter(n).full) fullAt.push(n)
    expect(fullAt).toEqual([6, 13, 20, 27])
  })

  test('landedDrops does not count the staged link', () => {
    expect([0, 1, 7].map(landedDrops)).toEqual([0, 0, 6])
  })

  test('warns only on a full meter', () => {
    expect([pipMeter(5), pipMeter(6), pipMeter(7)].map(isPushWarning)).toEqual([
      false,
      true,
      false,
    ])
  })
})

test.describe('pips in the game', () => {
  test('start empty', async ({ page }) => {
    await openGame(page)
    expect(await pips(page)).toEqual({ filled: 0, total: 6, warnings: 0 })
  })

  test('fill one slot per landed drop, with no warning yet', async ({
    page,
  }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 5))
    expect(await pips(page)).toEqual({ filled: 5, total: 6, warnings: 0 })
  })

  test('show full and warn before the push, then reset', async ({ page }) => {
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
      .toEqual({ filled: 6, total: 6, warnings: 1 })
    await expect
      .poll(() => pips(page), { intervals: [30] })
      .toEqual({ filled: 0, total: 7, warnings: 1 })
  })

  test('the second cycle has 7 slots', async ({ page }) => {
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, 6))
    expect(await pips(page)).toEqual({ filled: 0, total: 7, warnings: 1 })
  })
})
