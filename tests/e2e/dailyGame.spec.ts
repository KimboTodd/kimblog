/**
 * The daily puzzle in the live game: a date-seeded run, one attempt per day,
 * the saved result and the share text. Practice is never saved as a daily.
 */
import { expect, type Page, test } from '@playwright/test'
import { DAILY_BUTTON, SHARE_BUTTON } from '../../game/dropchain/view/layout'
import {
  DAILY_KEY,
  type DailyResult,
  dailyDate,
  dailySeed,
  shareText,
} from '../../lib/dropchain/daily'
import {
  openGame,
  QUIET_SEED,
  settle,
  startButtonPoint,
  toPage,
} from './dropchainHelpers'

const today = () => dailyDate(new Date())

const storedRaw = (page: Page) =>
  page.evaluate(k => localStorage.getItem(k), DAILY_KEY)

const storedDaily = async (page: Page): Promise<DailyResult | null> =>
  JSON.parse((await storedRaw(page)) ?? 'null')

const daily = (page: Page) => page.evaluate(() => window.__DROPCHAIN__?.daily())

/** Taps DAILY and waits until the game accepted it and the intro is over. */
const startDaily = async (page: Page) => {
  const { x, y } = await toPage(page, DAILY_BUTTON.x, DAILY_BUTTON.y)
  await settle(page, () => page.mouse.click(x, y))
}

const startPractice = async (page: Page) => {
  const { x, y } = await startButtonPoint(page)
  await settle(page, () => page.mouse.click(x, y))
}

/** Drops in the spawn column until the game ends (setup only). */
const playToGameOver = async (page: Page) => {
  await page.evaluate(async () => {
    const api = window.__DROPCHAIN__
    if (!api) throw new Error('no test API')
    api.setTimingScale(0.02)
    const idle = () =>
      new Promise<void>(resolve => {
        const check = () =>
          api.idle ? resolve() : requestAnimationFrame(check)
        check()
      })
    for (let i = 0; i < 300 && api.phase === 'playing'; i++) {
      api.act('drop')
      await idle()
    }
  })
  await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'over')
}

const playDaily = async (page: Page) => {
  await openGame(page)
  await startDaily(page)
  await playToGameOver(page)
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

test('a daily uses the date seed: the same first link every time', async ({
  page,
}) => {
  await openGame(page)
  await startDaily(page)
  const first = await page.evaluate(() => window.__DROPCHAIN__?.state()?.active)
  expect((await daily(page))?.mode).toBe('daily')
  expect((await daily(page))?.seed).toBe(dailySeed(today()))

  await page.reload()
  await openGame(page, QUIET_SEED) // the test seed must not touch a daily
  await startDaily(page)
  const again = await page.evaluate(() => window.__DROPCHAIN__?.state()?.active)
  expect(again).toEqual(first)
  expect((await daily(page))?.seed).toBe(dailySeed(today()))
})

test('practice is a normal game and writes no daily', async ({ page }) => {
  await openGame(page, QUIET_SEED)
  await startPractice(page)
  expect(await daily(page)).toMatchObject({
    mode: 'practice',
    seed: QUIET_SEED,
    played: false,
    stored: null,
  })
  await playToGameOver(page)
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
  })
  expect(await dailyWrites(page)).toBe(1)

  await page.reload()
  await openGame(page)
  expect(await storedDaily(page)).toEqual(saved)
  expect(await dailyWrites(page)).toBe(0)
  expect(await daily(page)).toMatchObject({ played: true, stored: saved })
})

test('one attempt a day: DAILY is spent, PRACTICE still starts', async ({
  page,
}) => {
  test.slow() // two full games
  await playDaily(page)
  const saved = await storedDaily(page)

  await page.reload()
  await openGame(page, QUIET_SEED)
  expect((await daily(page))?.played).toBe(true)
  // A press on the spent DAILY does nothing, so PRACTICE next still starts.
  const { x, y } = await toPage(page, DAILY_BUTTON.x, DAILY_BUTTON.y)
  await page.mouse.click(x, y)
  await startPractice(page)
  expect((await daily(page))?.mode).toBe('practice')

  await playToGameOver(page)
  expect(await storedDaily(page)).toEqual(saved)
})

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
  expect(share).toEqual({ text: shareText(saved), copied: false })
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
  expect(share).toEqual({ text: shareText(saved), copied: true })
  expect(
    await page.evaluate(
      () => (window as unknown as { copied: string[] }).copied,
    ),
  ).toEqual([shareText(saved)])
})

test('unavailable storage does not stop a daily or its share', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked')
      },
    })
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await playDaily(page)
  const { x, y } = await toPage(page, SHARE_BUTTON.x, SHARE_BUTTON.y)
  await page.mouse.click(x, y)
  await page.waitForFunction(() => window.__DROPCHAIN__?.daily()?.share != null)
  expect((await daily(page))?.stored).toBeNull()
})
