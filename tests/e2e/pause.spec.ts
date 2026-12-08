import { expect, type Page } from '@playwright/test'
import { nextPaused } from '../../game/dropchain/pause'
import {
  columnPoint,
  getState,
  playDrops,
  QUIET_SEED,
  seedGame,
  setUpCascade,
  shareGame,
  sharedTest as test,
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

/**
 * Lets the page run at least `n` frames and `ms` of wall time. A frozen game
 * can only be shown by waiting, so this bounds the wait by both: on a slow
 * machine frames are few (the game steps at most ~200 ms per frame), on a
 * fast one they are many but the time floor is still a beat or more.
 */
const idleFor = (page: Page, n: number, ms: number) =>
  page.evaluate(
    ([frameCount, minMs]) =>
      new Promise<void>(resolve => {
        const start = performance.now()
        const tick = (left: number) =>
          left <= 0 && performance.now() - start >= minMs
            ? resolve()
            : requestAnimationFrame(() => tick(left - 1))
        tick(frameCount)
      }),
    [n, ms],
  )

const hidePage = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  })

const showPage = (page: Page) =>
  page.evaluate(() => {
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    })
  })

const blurWindow = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event('blur')))

const tapOverlay = async (page: Page) => {
  const { x, y } = await columnPoint(page, 3)
  await page.mouse.click(x, y)
}

test.describe('pause on hidden or blur', () => {
  shareGame()
  // A hidden-page test leaves `document.hidden` overridden on the shared page.
  test.afterEach(({ page }) => showPage(page))

  test('does not pause on the title screen', async ({ page }) => {
    await seedGame(page)
    await blurWindow(page)
    await idleFor(page, 3, 300)
    expect(await isPaused(page)).toBe(false)
  })

  test('blur freezes a cascade; tapping the overlay finishes it once', async ({
    page,
  }) => {
    // The cascade runs at real speed and steps by frames, so a loaded machine
    // plays it slowly. Waits below are on state, so allow the time.
    test.slow()
    await setUpCascade(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    // Blur in the same page task that sees the first beat. A separate
    // round trip let a slow machine run the real-speed cascade past the test.
    const atBlur = await page.evaluate(
      () =>
        new Promise<{ idle: boolean; beats: number }>(resolve => {
          const check = () => {
            const api = window.__DROPCHAIN__
            if (!api || api.beats().length < 1)
              return requestAnimationFrame(check)
            window.dispatchEvent(new Event('blur'))
            resolve({ idle: api.idle, beats: api.beats().length })
          }
          check()
        }),
    )
    expect(atBlur.idle).toBe(false)
    expect(await isPaused(page)).toBe(true)
    const stateBefore = await getState(page)

    await idleFor(page, 3, 600)
    expect(
      await page.evaluate(() => window.__DROPCHAIN__?.beats().length),
    ).toBe(atBlur.beats)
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
    await seedGame(page, QUIET_SEED)
    await page.evaluate(() => window.__DROPCHAIN__?.act('start'))
    await blurWindow(page)
    expect(await isPaused(page)).toBe(true)
    await idleFor(page, 3, 600)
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
    await seedGame(page, QUIET_SEED)
    await playDrops(page, [])
    const before = await getState(page)
    await hidePage(page)
    expect(await isPaused(page)).toBe(true)

    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused === false)
    // Phaser reads keys on the next frame: let the resume key be seen (and
    // wrongly acted on) before checking that it was not.
    await idleFor(page, 3, 300)
    expect((await getState(page))?.active?.x).toBe(before?.active?.x)

    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      x => window.__DROPCHAIN__?.state()?.active?.x !== x,
      before?.active?.x,
    )
  })

  test('tapping the overlay does not drop or aim', async ({ page }) => {
    await seedGame(page)
    await playDrops(page, [])
    const before = await getState(page)
    await blurWindow(page)
    await tapOverlay(page)
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused === false)
    // Give a wrongly handled tap its frames to act before checking it did not.
    await idleFor(page, 3, 300)
    expect(await getState(page)).toEqual(before)
  })

  test('pause during the score count-up holds the display; resume completes it', async ({
    page,
  }) => {
    const info = () => page.evaluate(() => window.__DROPCHAIN__?.score())
    await setUpCascade(page)
    // Slow the replay so the count-up window is wide.
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(2))
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.score().counting)
    await hidePage(page)
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused)
    const held = (await info())?.displayed
    await idleFor(page, 20, 0)
    const after = await info()
    expect(after?.displayed).toBe(held)
    expect(after?.counting).toBe(true)

    // Resume with a tap on the cover (the page is "visible" again).
    await showPage(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('left'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const done = await info()
    expect(done?.counting).toBe(false)
    expect(done?.displayed).toBe(
      await page.evaluate(() => window.__DROPCHAIN__?.state()?.score),
    )
  })
})
