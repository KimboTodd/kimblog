import { expect, type Page, test } from '@playwright/test'
import {
  CELL,
  GAP,
  HUD,
  SETTINGS_PANEL,
} from '../../game/dropchain/view/layout'
import {
  clickSettingsRow,
  columnPoint,
  counter,
  cssScale,
  getLayout,
  getMismatches,
  getPhase,
  getState,
  hudPoint,
  openGame,
  openSettings,
  settle,
  setUpCascade,
  startButtonPoint,
  swipe,
  waitForOrientation,
} from './dropchainHelpers'

/** The tappable boxes of a layout plus the settings panel's rows. */
const touchTargets = (hud: (typeof HUD)['portrait']) =>
  Object.entries({
    settings: hud.settings,
    left: hud.left,
    drop: hud.drop,
    right: hud.right,
    ...Object.fromEntries(
      Object.entries(SETTINGS_PANEL.rows).map(([k, v]) => [`row ${k}`, v]),
    ),
  })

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
    const left = await hudPoint(page, 'left')
    const right = await hudPoint(page, 'right')
    const drop = await hudPoint(page, 'drop')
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

  test('settings > HOW TO PLAY opens the instructions', async ({ page }) => {
    await openGame(page)
    await openSettings(page, 'touch')
    await clickSettingsRow(page, 'help', 'touch')
    // The dialog wrapper has no box of its own; its heading does.
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'HOW TO PLAY' }),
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
    const { orientation } = await getLayout(page)
    for (const [name, { width, height }] of touchTargets(HUD[orientation])) {
      expect(width * scale, name).toBeGreaterThanOrEqual(44)
      expect(height * scale, name).toBeGreaterThanOrEqual(44)
    }
  })

  test.describe('swipes', () => {
    const startPlaying = async (page: Page) => {
      await openGame(page)
      const start = await startButtonPoint(page)
      await settle(page, () => page.touchscreen.tap(start.x, start.y))
      return { pitch: (CELL + GAP) * (await cssScale(page)) }
    }
    const activeColumn = async (page: Page) => (await getState(page))?.active?.x

    test('swiping left or right moves one column', async ({ page }) => {
      const { pitch } = await startPlaying(page)
      const from = await columnPoint(page, 3)
      await settle(page, () => swipe(page, from, -pitch, 0))
      expect(await activeColumn(page)).toBe(2)
      await settle(page, () => swipe(page, from, pitch, 0))
      await settle(page, () => swipe(page, from, pitch, 0))
      expect(await activeColumn(page)).toBe(4)
      // Swiping never taps: nothing aimed at the swipe's start, nothing dropped.
      expect((await getState(page))?.linksDropped).toBe(1)
    })

    test('a longer swipe moves more columns', async ({ page }) => {
      const { pitch } = await startPlaying(page)
      const from = await columnPoint(page, 3)
      await settle(page, () => swipe(page, from, 2 * pitch, 0))
      expect(await activeColumn(page)).toBe(5)
    })

    test('swiping down drops once, even from the aimed column', async ({
      page,
    }) => {
      const { pitch } = await startPlaying(page)
      const from = await columnPoint(page, 3)
      expect(await activeColumn(page)).toBe(3)
      await settle(page, () => swipe(page, from, 0, 2 * pitch))
      const state = await getState(page)
      expect(state?.linksDropped).toBe(2)
      expect(state?.grid[7][3][0]).toBeGreaterThan(0)
      expect(await getMismatches(page)).toBe(0)
    })

    test('swiping down during a cascade fast-forwards it', async ({ page }) => {
      await setUpCascade(page)
      const pitch = (CELL + GAP) * (await cssScale(page))
      const from = await columnPoint(page, 3)
      const before = await counter(page, 'actions')
      await swipe(page, from, 0, 2 * pitch)
      await page.waitForFunction(
        n => window.__DROPCHAIN__?.actions === n,
        before + 1,
      )
      await swipe(page, from, 0, 2 * pitch)
      await page.waitForFunction(() => window.__DROPCHAIN__?.fastForwards === 1)
      await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
      expect(await getMismatches(page)).toBe(0)
    })

    test('moves apply while a drop is animating', async ({ page }) => {
      await setUpCascade(page)
      const pitch = (CELL + GAP) * (await cssScale(page))
      const from = await columnPoint(page, 3)
      const before = await counter(page, 'actions')
      await swipe(page, from, 0, 2 * pitch)
      await page.waitForFunction(
        n => window.__DROPCHAIN__?.actions === n,
        before + 1,
      )
      const column = await activeColumn(page)
      await swipe(page, from, -pitch, 0)
      await page.waitForFunction(
        n => window.__DROPCHAIN__?.actions === n,
        before + 2,
      )
      expect(await activeColumn(page)).toBe((column ?? 0) - 1)
    })
  })

  test('the layout follows a rotation, without a reload', async ({ page }) => {
    await openGame(page)
    expect(await getLayout(page)).toMatchObject({ orientation: 'portrait' })
    await page.setViewportSize({ width: 915, height: 412 })
    await waitForOrientation(page, 'landscape')
    // The canvas now shows the wide world and still fits the screen.
    const box = await page.locator('canvas').boundingBox()
    const { world } = await getLayout(page)
    expect(box?.width).toBeGreaterThan(box?.height ?? 0)
    expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(
      world.width / world.height,
      1,
    )
    // Landscape touch targets stay ≥ 44 CSS px.
    const scale = await cssScale(page)
    for (const [name, { width, height }] of touchTargets(HUD.landscape)) {
      expect(width * scale, name).toBeGreaterThanOrEqual(44)
      expect(height * scale, name).toBeGreaterThanOrEqual(44)
    }
    // Buttons work where the landscape layout puts them.
    const start = await startButtonPoint(page)
    await settle(page, () => page.touchscreen.tap(start.x, start.y))
    const right = await hudPoint(page, 'right')
    await settle(page, () => page.touchscreen.tap(right.x, right.y))
    expect((await getState(page))?.active?.x).toBe(4)
    await page.setViewportSize({ width: 412, height: 915 })
    await waitForOrientation(page, 'portrait')
    expect((await getState(page))?.active?.x).toBe(4)
  })
})
