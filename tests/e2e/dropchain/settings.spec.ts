/** The settings gear and its panel: FX, SOUND and HOW TO PLAY rows. */
import { expect, type Page, test } from '@playwright/test'
import { EFFECTS_KEY } from '../../../game/dropchain/fx/effects'
import { AUDIO_KEY } from '../../../game/dropchain/sound/audioSettings'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import {
  clickSettingsRow,
  closeSettings,
  getPhase,
  getState,
  openGame,
  openSettings,
  toPage,
} from './dropchainHelpers'

const reduced = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().reduced)
const muted = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.audio().muted)
const stored = (page: Page, key: string) =>
  page.evaluate(k => window.localStorage.getItem(k), key)

// Own page per test: localStorage carries between tests in a shared page (saved FX and sound settings would leak).
test.describe('settings panel', () => {
  test('the FX and SOUND rows update the settings and survive a reload', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openGame(page)
    await openSettings(page)
    await clickSettingsRow(page, 'fx')
    await clickSettingsRow(page, 'sound')
    await page.waitForFunction(
      () =>
        window.__DROPCHAIN__?.effects().reduced === true &&
        window.__DROPCHAIN__?.audio().muted === true,
    )
    expect(await stored(page, EFFECTS_KEY)).toBe('true')
    expect(JSON.parse((await stored(page, AUDIO_KEY)) ?? 'null')).toMatchObject(
      { muted: true },
    )
    // Toggling leaves the panel open.
    expect(await page.evaluate(() => window.__DROPCHAIN__?.settingsOpen)).toBe(
      true,
    )

    await openGame(page)
    expect(await reduced(page)).toBe(true)
    expect(await muted(page)).toBe(true)

    await openSettings(page)
    await clickSettingsRow(page, 'fx')
    await clickSettingsRow(page, 'sound')
    await page.waitForFunction(
      () =>
        window.__DROPCHAIN__?.effects().reduced === false &&
        window.__DROPCHAIN__?.audio().muted === false,
    )
  })

  test('opening and closing it does not start the game or touch the score', async ({
    page,
  }) => {
    await openGame(page)
    await openSettings(page)
    // A tap beside the panel closes it and starts nothing.
    expect(await getPhase(page)).toBe('title')
    const outside = await toPage(page, 30, 520)
    await page.mouse.click(outside.x, outside.y)
    await page.waitForFunction(() => !window.__DROPCHAIN__?.settingsOpen)
    expect(await getPhase(page)).toBe('title')
    expect(await getState(page)).toBeNull()

    await openSettings(page)
    await closeSettings(page)
    expect(await getPhase(page)).toBe('title')
  })

  test('mid-game the board ignores input and pause is untouched', async ({
    page,
  }) => {
    await openGame(page)
    await page.keyboard.press('s')
    await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'playing')
    const before = await getState(page)

    await openSettings(page)
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowDown']) {
      await page.keyboard.press(key)
    }
    // A tap beside the panel closes it without aiming or dropping.
    const outside = await toPage(page, 30, 520)
    await page.mouse.click(outside.x, outside.y)
    await page.waitForFunction(() => !window.__DROPCHAIN__?.settingsOpen)
    const after = await getState(page)
    expect(after?.active?.x).toBe(before?.active?.x)
    expect(after?.linksDropped).toBe(before?.linksDropped)
    expect(after?.score).toBe(before?.score)
    expect(await page.evaluate(() => window.__DROPCHAIN__?.paused)).toBe(false)

    // Input works again once it is closed.
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      x => window.__DROPCHAIN__?.state()?.active?.x === x,
      (before?.active?.x ?? 3) - 1,
    )
  })

  test('the M key still toggles sound while the panel is open', async ({
    page,
  }) => {
    await openGame(page)
    await openSettings(page)
    await page.keyboard.press('m')
    await page.waitForFunction(() => window.__DROPCHAIN__?.audio().muted)
  })
})
