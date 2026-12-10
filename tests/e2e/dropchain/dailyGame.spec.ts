/**
 * The daily puzzle in the live game: a date-seeded run, one attempt per day,
 * the saved result and the share text. Practice is never saved as a daily.
 */

import { expect, type Page, test } from '@playwright/test'
import { SHARE_BUTTON } from '../../../game/dropchain/ui/layout'
import {
  DAILY_KEY,
  dailyDate,
  dailySeed,
  shareText,
} from '../../../lib/dropchain/daily'
import type { DailyResult } from '../../../lib/dropchain/types'
import {
  openGame,
  playOut,
  QUIET_SEED,
  settle,
  titleBoxPoint,
  toPage,
} from './dropchainHelpers'

const today = () => dailyDate(new Date())

const storedRaw = (page: Page) =>
  page.evaluate(k => localStorage.getItem(k), DAILY_KEY)

const storedDaily = async (page: Page): Promise<DailyResult | null> =>
  JSON.parse((await storedRaw(page)) ?? 'null')

const daily = (page: Page) => page.evaluate(() => window.__DROPCHAIN__?.daily())

/**
 * Taps the title box and waits until the game accepted it and the intro is
 * over. On a fresh title (no test seed) the box starts today's daily; once
 * today's daily is played, or with a test seed, it starts practice.
 */
const tapTitle = async (page: Page) => {
  const { x, y } = await titleBoxPoint(page)
  await settle(page, () => page.mouse.click(x, y))
}

const playDaily = async (page: Page) => {
  await openGame(page, null)
  await tapTitle(page)
  await playOut(page, true)
}

/** Counts the page's writes to the daily key. */
const countDailyWrites = (page: Page) =>
  page.addInitScript(key => {
    const w = window as unknown as { dailyWrites: number }
    w.dailyWrites = 0
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k === key) w.dailyWrites += 1
      return set.call(this, k, v)
    }
  }, DAILY_KEY)

const dailyWrites = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { dailyWrites: number }).dailyWrites,
  )

// Own page per test: localStorage carries between tests in a shared page (the saved daily result would leak).
test('practice is a normal game and writes no daily', async ({ page }) => {
  await openGame(page, QUIET_SEED)
  await tapTitle(page)
  expect(await daily(page)).toMatchObject({
    mode: 'practice',
    seed: QUIET_SEED,
    played: false,
    stored: null,
  })
  await playOut(page)
  expect(await storedRaw(page)).toBeNull()
})

test('game over in a daily saves the result once, across a reload', async ({
  page,
}) => {
  await countDailyWrites(page)
  await playDaily(page)
  const info = await page.evaluate(() => ({
    bests: window.__DROPCHAIN__?.bests(),
    state: window.__DROPCHAIN__?.state(),
  }))
  const saved = await storedDaily(page)
  expect(saved).toEqual({
    date: today(),
    score: info.state?.score,
    level: info.bests?.run.level,
    longestChain: info.bests?.run.longestChain,
    board: info.state?.grid.slice(1).map(row => row.map(([value]) => value)),
  })
  expect(await dailyWrites(page)).toBe(1)

  await page.reload()
  await openGame(page)
  expect(await storedDaily(page)).toEqual(saved)
  expect(await dailyWrites(page)).toBe(0)
  expect(await daily(page)).toMatchObject({ played: true, stored: saved })
})

test('one attempt a day: the title offers practice once the daily is played', async ({
  page,
}) => {
  // A result saved earlier today (playing the daily is covered above).
  const saved: DailyResult = {
    date: today(),
    score: 120,
    level: 2,
    longestChain: 3,
  }
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [DAILY_KEY, JSON.stringify(saved)],
  )
  await openGame(page, QUIET_SEED)
  expect((await daily(page))?.played).toBe(true)
  expect((await daily(page))?.title).toContain('DAILY CLEARED')
  await tapTitle(page)
  expect(await daily(page)).toMatchObject({
    mode: 'practice',
    seed: QUIET_SEED,
  })
  expect((await daily(page))?.seed).not.toBe(dailySeed(today()))

  await playOut(page)
  expect(await storedDaily(page)).toEqual(saved)
})

test("the title box starts today's daily on a fresh title", async ({
  page,
}) => {
  await openGame(page, null)
  expect((await daily(page))?.title[0]).toBe('PRESS START')
  await tapTitle(page)
  expect(await daily(page)).toMatchObject({
    mode: 'daily',
    seed: dailySeed(today()),
  })
})

test("the S key starts today's daily too", async ({ page }) => {
  await openGame(page, null)
  await settle(page, () => page.keyboard.press('s'))
  expect(await daily(page)).toMatchObject({
    mode: 'daily',
    seed: dailySeed(today()),
  })
})

test('S after the daily is played starts practice, never a saved daily', async ({
  page,
}) => {
  const stored: DailyResult = {
    date: today(),
    score: 120,
    level: 2,
    longestChain: 3,
  }
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [DAILY_KEY, JSON.stringify(stored)],
  )
  await openGame(page, null)
  expect((await daily(page))?.title).toEqual([
    'PLAY ON',
    'DAILY CLEARED',
    'SCORE 120  LVL 2  CHAIN 3',
  ])
  await settle(page, () => page.keyboard.press('s'))
  const info = await daily(page)
  expect(info?.mode).toBe('practice')
  expect(info?.seed).not.toBe(dailySeed(today()))

  await playOut(page)
  expect(await storedDaily(page)).toEqual(stored)
})

const shareUrl = (page: Page) => `${new URL(page.url()).origin}/dropchain`

const shareAfterDaily = async (page: Page) => {
  await playDaily(page)
  const { x, y } = await toPage(page, SHARE_BUTTON.x, SHARE_BUTTON.y)
  await page.mouse.click(x, y)
  await page.waitForFunction(() => window.__DROPCHAIN__?.daily()?.share != null)
  const saved = await storedDaily(page)
  if (!saved) throw new Error('no stored daily')
  return { saved, share: (await daily(page))?.share }
}

test('SHARE shows the share text when the clipboard is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', { value: undefined }),
  )
  const { saved, share } = await shareAfterDaily(page)
  expect(share).toEqual({
    text: shareText(saved, shareUrl(page)),
    copied: false,
  })
})

test('SHARE copies the share text to the clipboard', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { copied: string[] }
    w.copied = []
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          w.copied.push(text)
        },
      },
    })
  })
  const { saved, share } = await shareAfterDaily(page)
  expect(share).toEqual({
    text: shareText(saved, shareUrl(page)),
    copied: true,
  })
  expect(
    await page.evaluate(
      () => (window as unknown as { copied: string[] }).copied,
    ),
  ).toEqual([shareText(saved, shareUrl(page))])
})

test('SHARE opens the share sheet with the text; a cancelled sheet is no error', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const w = window as unknown as { sheets: unknown[] }
    w.sheets = []
    Object.defineProperty(navigator, 'share', {
      value: async (data: unknown) => {
        w.sheets.push(data)
        throw new DOMException('cancelled', 'AbortError')
      },
    })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await playDaily(page)
  const { x, y } = await toPage(page, SHARE_BUTTON.x, SHARE_BUTTON.y)
  await page.mouse.click(x, y)
  await page.waitForFunction(
    () => (window as unknown as { sheets: unknown[] }).sheets.length > 0,
  )
  const saved = await storedDaily(page)
  if (!saved) throw new Error('no stored daily')
  expect(
    await page.evaluate(
      () => (window as unknown as { sheets: unknown[] }).sheets,
    ),
  ).toEqual([{ text: shareText(saved, shareUrl(page)) }])
  // Cancelled: no clipboard fallback, so nothing is shown.
  expect((await daily(page))?.share).toBeNull()
})
