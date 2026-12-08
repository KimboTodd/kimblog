/**
 * Reduced effects: the pure default and parsing rules (no page), then the
 * system default in the real game. The settings row and its persistence are
 * in settings.spec.ts.
 */
import { expect, type Page, test } from '@playwright/test'
import {
  EFFECTS_KEY,
  parseStoredEffects,
  resolveReducedEffects,
} from '../../../game/dropchain/fx/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { openGame } from './dropchainHelpers'

const reduced = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().reduced)

const stored = (page: Page) =>
  page.evaluate(k => window.localStorage.getItem(k), EFFECTS_KEY)

test.describe('reduced effects toggle', () => {
  test('defaults to reduced when the system prefers reduced motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openGame(page)
    expect(await reduced(page)).toBe(true)
    expect(await stored(page)).toBeNull()
  })
})
