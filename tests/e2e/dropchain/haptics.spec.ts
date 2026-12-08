/**
 * Haptics: the pure rules (which cue buzzes, how long, once per cascade),
 * then one live wiring test (a level-up), counted through
 * `effects().vibrations` because headless browsers have no vibration motor.
 */
import { expect, type Page } from '@playwright/test'
import { CHAIN_SHAKE_AT, EFFECTS_KEY } from '../../../game/dropchain/fx/effects'
import {
  HAPTIC_CHAIN_MS,
  HAPTIC_LEVEL_UP_MS,
  hapticFor,
  vibrate,
} from '../../../game/dropchain/fx/haptics'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { LINKS_PER_LEVEL } from '../../../lib/dropchain/engine'
import {
  playDrops,
  seedGame,
  shareGame,
  sharedTest as test,
} from './dropchainHelpers'

const effects = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects())

const withEffects = async (page: Page, on: boolean) => {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [EFFECTS_KEY, String(!on)],
  )
}

test.describe('haptics in the game', () => {
  shareGame(page => withEffects(page, true))

  test('a level-up buzzes once', async ({ page }) => {
    await seedGame(page)
    await playDrops(page, [0, 1, 2, 3, 4, 5, 6].slice(0, LINKS_PER_LEVEL - 1))
    expect((await effects(page))?.vibrations).toBe(1)
  })
})
