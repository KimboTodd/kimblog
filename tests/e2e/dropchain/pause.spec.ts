import { expect, type Page } from '@playwright/test'
import { nextPaused } from '../../../game/dropchain/pause'
import {
  CHAIN_COLUMN,
  CHAIN_STAGE,
  columnPoint,
  getState,
  playDrops,
  QUIET_SEED,
  seedGame,
  shareGame,
  stageAt,
  sharedTest as test,
} from './dropchainHelpers'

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
    await seedGame(page)
    await stageAt(page, CHAIN_STAGE, CHAIN_COLUMN)
    await page.evaluate(() => {
      window.__DROPCHAIN__?.setTimingScale(0.25)
      window.__DROPCHAIN__?.act('drop')
    })
    // Blur in the same page task that sees the first beat.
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

    // Setup: the rest of the cascade need not play at a watchable speed.
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.02))
    await tapOverlay(page)
    expect(await isPaused(page)).toBe(false)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    // Counted straight through: none lost, none repeated.
    expect(beats?.length).toBeGreaterThanOrEqual(3)
    expect(beats?.map(b => b.combo)).toEqual(beats?.map((_, i) => i + 1))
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
    await seedGame(page)
    await stageAt(page, CHAIN_STAGE, CHAIN_COLUMN)
    await page.evaluate(() => {
      window.__DROPCHAIN__?.setTimingScale(0.5)
      window.__DROPCHAIN__?.act('drop')
    })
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
    // Setup: the rest need not play at a watchable speed.
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.02))
    await page.evaluate(() => window.__DROPCHAIN__?.act('left'))
    // The score tail may outlive the replay, so wait for both.
    await page.waitForFunction(
      () =>
        window.__DROPCHAIN__?.idle && !window.__DROPCHAIN__.score().counting,
    )
    const done = await info()
    expect(done?.counting).toBe(false)
    expect(done?.displayed).toBe(
      await page.evaluate(() => window.__DROPCHAIN__?.state()?.score),
    )
  })
})
