/**
 * Reduced effects: the pure default and parsing rules (no page), then the
 * toggle in the real game: the system default, the HUD button and its
 * persistence.
 */
import { expect, type Page, test } from '@playwright/test'
import {
  EFFECTS_KEY,
  parseStoredEffects,
  resolveReducedEffects,
} from '../../game/dropchain/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { clickSettingsRow, openGame, openSettings } from './dropchainHelpers'

test.describe('reduced effects settings (pure)', () => {
  test('a stored choice wins over the system preference', () => {
    expect(resolveReducedEffects(false, true)).toBe(false)
    expect(resolveReducedEffects(true, false)).toBe(true)
  })

  test('without a stored choice it follows the system preference', () => {
    expect(resolveReducedEffects(null, true)).toBe(true)
    expect(resolveReducedEffects(null, false)).toBe(false)
  })

  test('only "true" and "false" are stored choices', () => {
    expect(parseStoredEffects('true')).toBe(true)
    expect(parseStoredEffects('false')).toBe(false)
    for (const raw of [null, '', 'yes', '1', '{"reduced":true}', 'TRUE']) {
      expect(parseStoredEffects(raw), `raw: ${raw}`).toBeNull()
    }
  })
})

const reduced = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().reduced)

const stored = (page: Page) =>
  page.evaluate(k => window.localStorage.getItem(k), EFFECTS_KEY)

const clickToggle = async (page: Page) => {
  await openSettings(page)
  await clickSettingsRow(page, 'fx')
}

test.describe('reduced effects toggle', () => {
  test('defaults to effects on without a motion preference', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openGame(page)
    expect(await reduced(page)).toBe(false)
  })

  test('defaults to reduced when the system prefers reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openGame(page)
    expect(await reduced(page)).toBe(true)
    expect(await stored(page)).toBeNull()
  })

  test('the settings FX row flips it, saves it and survives a reload', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await openGame(page)
    await clickToggle(page)
    await page.waitForFunction(() => window.__DROPCHAIN__?.effects().reduced)
    expect(await stored(page)).toBe('true')

    await openGame(page)
    expect(await reduced(page)).toBe(true)

    await clickToggle(page)
    await page.waitForFunction(() => !window.__DROPCHAIN__?.effects().reduced)
    await openGame(page)
    expect(await reduced(page)).toBe(false)
  })

  test('a stored choice wins over the system preference', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      [EFFECTS_KEY, 'false'],
    )
    await openGame(page)
    expect(await reduced(page)).toBe(false)
  })
})
