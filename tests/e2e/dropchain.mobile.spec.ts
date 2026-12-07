import { expect, test } from '@playwright/test'
import {
  BOARD_LEFT,
  BOARD_WIDTH,
  GAME_WIDTH,
  HELP_BUTTON,
  PAD,
} from '../../game/dropchain/view/layout'
import {
  columnPoint,
  cssScale,
  getMismatches,
  getPhase,
  getState,
  helpButtonPoint,
  openGame,
  settle,
  startButtonPoint,
  toPage,
} from './dropchainHelpers'

// Runs only in the `mobile` project (Pixel 7, touch); see playwright.config.ts.
test.describe('DropChain on a phone', () => {
  test('tap a column to aim, tap it again to drop', async ({ page }) => {
    await openGame(page)
    const start = await startButtonPoint(page)
    await settle(page, () => page.touchscreen.tap(start.x, start.y))
    expect(await getPhase(page)).toBe('playing')
    const first = await getState(page)
    expect(first?.active?.x).toBe(3)

    const column0 = await columnPoint(page, 0)
    await settle(page, () => page.touchscreen.tap(column0.x, column0.y))
    let state = await getState(page)
    expect(state?.active?.x).toBe(0)
    expect(state?.linksDropped).toBe(1)

    await settle(page, () => page.touchscreen.tap(column0.x, column0.y))
    state = await getState(page)
    expect(state?.linksDropped).toBe(2)
    expect(state?.grid[7][0][0]).toBe(first?.active?.value)
    expect(await getMismatches(page)).toBe(0)
  })

  test('the ◀ DROP ▶ pad moves and drops', async ({ page }) => {
    await openGame(page)
    const start = await startButtonPoint(page)
    await settle(page, () => page.touchscreen.tap(start.x, start.y))
    const left = await toPage(page, BOARD_LEFT + PAD.side / 2, PAD.y)
    const right = await toPage(
      page,
      BOARD_LEFT + BOARD_WIDTH - PAD.side / 2,
      PAD.y,
    )
    const drop = await toPage(page, GAME_WIDTH / 2, PAD.y)
    await settle(page, () => page.touchscreen.tap(left.x, left.y))
    expect((await getState(page))?.active?.x).toBe(2)
    await settle(page, () => page.touchscreen.tap(right.x, right.y))
    await settle(page, () => page.touchscreen.tap(right.x, right.y))
    expect((await getState(page))?.active?.x).toBe(4)
    await settle(page, () => page.touchscreen.tap(drop.x, drop.y))
    const state = await getState(page)
    expect(state?.linksDropped).toBe(2)
    expect(state?.grid[7][4][0]).toBeGreaterThan(0)
  })

  test('tapping ? opens how to play', async ({ page }) => {
    await openGame(page)
    const help = await helpButtonPoint(page)
    await page.touchscreen.tap(help.x, help.y)
    // The dialog wrapper has no box of its own; its heading does.
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'INSTRUCTIONS' }),
    ).toBeVisible()
  })

  test('fits a phone: no horizontal scroll, touch targets ≥ 44 CSS px', async ({
    page,
  }) => {
    await openGame(page)
    const { scrollWidth, innerWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }))
    expect(scrollWidth).toBeLessThanOrEqual(innerWidth)
    const scale = await cssScale(page)
    expect(PAD.side * scale).toBeGreaterThanOrEqual(44)
    expect(PAD.height * scale).toBeGreaterThanOrEqual(44)
    expect(HELP_BUTTON.size * scale).toBeGreaterThanOrEqual(44)
  })
})
