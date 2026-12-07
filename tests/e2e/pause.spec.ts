import { expect, type Page, test } from '@playwright/test'
import { nextPaused } from '../../game/dropchain/pause'
import {
  columnPoint,
  getState,
  openGame,
  playDrops,
  QUIET_SEED,
  setUpCascade,
} from './dropchainHelpers'

test.describe('nextPaused (pure)', () => {
  const playing = { phase: 'playing', locked: false } as const

  test('an interruption pauses a game in play', () => {
    expect(nextPaused(false, 'interrupt', playing)).toBe(true)
  })

  test('an interruption stays paused when already paused', () => {
    expect(nextPaused(true, 'interrupt', playing)).toBe(true)
  })

  for (const phase of ['title', 'over'] as const) {
    test(`an interruption on the ${phase} screen does not pause`, () => {
      expect(nextPaused(false, 'interrupt', { phase, locked: false })).toBe(
        false,
      )
    })
  }

  test('an interruption leaves the instructions modal alone', () => {
    expect(
      nextPaused(false, 'interrupt', { phase: 'playing', locked: true }),
    ).toBe(false)
  })

  test('resume always unpauses', () => {
    expect(nextPaused(true, 'resume', playing)).toBe(false)
    expect(nextPaused(false, 'resume', playing)).toBe(false)
  })
})

const isPaused = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.paused)

/** Waits for `n` animation frames (the page keeps rendering while paused). */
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

const hidePage = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })

const blurWindow = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event('blur')))

const tapOverlay = async (page: Page) => {
  const { x, y } = await columnPoint(page, 3)
  await page.mouse.click(x, y)
}

test.describe('pause on hidden or blur', () => {
  test('does not pause on the title screen', async ({ page }) => {
    await openGame(page)
    await blurWindow(page)
    await frames(page, 3)
    expect(await isPaused(page)).toBe(false)
  })

  test('blur freezes a cascade; tapping the overlay finishes it once', async ({
    page,
  }) => {
    await setUpCascade(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(
      () => (window.__DROPCHAIN__?.beats().length ?? 0) >= 1,
    )
    const stateBefore = await getState(page)
    await blurWindow(page)
    expect(await isPaused(page)).toBe(true)

    const seen = await page.evaluate(() => window.__DROPCHAIN__?.beats().length)
    await frames(page, 40)
    expect(
      await page.evaluate(() => window.__DROPCHAIN__?.beats().length),
    ).toBe(seen)
    expect(await page.evaluate(() => window.__DROPCHAIN__?.idle)).toBe(false)
    expect(await getState(page)).toEqual(stateBefore)

    await tapOverlay(page)
    expect(await isPaused(page)).toBe(false)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    // The same six beats an uninterrupted run shows: none lost, none repeated.
    expect(beats?.map(b => b.combo)).toEqual([1, 1, 2, 3, 4, 5])
    expect(await page.evaluate(() => window.__DROPCHAIN__?.mismatches)).toBe(0)
  })

  test('pausing during the start beat holds the first link until resume', async ({
    page,
  }) => {
    await openGame(page, QUIET_SEED)
    await page.evaluate(() => window.__DROPCHAIN__?.act('start'))
    await blurWindow(page)
    expect(await isPaused(page)).toBe(true)
    await frames(page, 60)
    expect(await page.evaluate(() => window.__DROPCHAIN__?.idle)).toBe(false)
    expect(await page.evaluate(() => window.__DROPCHAIN__?.pips().filled)).toBe(
      0,
    )
    await tapOverlay(page)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    expect(await page.evaluate(() => window.__DROPCHAIN__?.pips().filled)).toBe(
      1,
    )
  })

  test('a hidden page pauses; a key resumes without acting', async ({
    page,
  }) => {
    await openGame(page, QUIET_SEED)
    await playDrops(page, [])
    const before = await getState(page)
    await hidePage(page)
    expect(await isPaused(page)).toBe(true)

    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused === false)
    expect((await getState(page))?.active?.x).toBe(before?.active?.x)

    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      x => window.__DROPCHAIN__?.state()?.active?.x !== x,
      before?.active?.x,
    )
  })

  test('tapping the overlay does not drop or aim', async ({ page }) => {
    await openGame(page)
    await playDrops(page, [])
    const before = await getState(page)
    await blurWindow(page)
    await tapOverlay(page)
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused === false)
    expect(await getState(page)).toEqual(before)
  })
})
