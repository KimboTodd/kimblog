/**
 * Level-up flash: the pure preset keeps within the flash budget, and the
 * live game flashes on a level-up unless effects are reduced. Tests count
 * `effects().flashes` instead of looking at pixels.
 */
import { expect, type Page, test } from '@playwright/test'
import {
  EFFECTS_KEY,
  FLASH,
  MIN_FLASH_GAP_MS,
} from '../../game/dropchain/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { LINKS_PER_LEVEL } from '../../lib/dropchain/engine'
import { openGame, playDrops } from './dropchainHelpers'

test.describe('flash preset (pure)', () => {
  test('is short, faint and rate-limited to 3 a second', () => {
    expect(FLASH.duration).toBeLessThan(300)
    expect(FLASH.alpha).toBeLessThanOrEqual(0.2)
    expect(1000 / MIN_FLASH_GAP_MS).toBeLessThanOrEqual(3)
    // The fade ends well before the next flash may start.
    expect(FLASH.duration).toBeLessThan(MIN_FLASH_GAP_MS)
  })
})

const flashes = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().flashes ?? 0)

const withEffects = async (page: Page, on: boolean) => {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [EFFECTS_KEY, String(!on)],
  )
}

// The opening link counts, so this many drops reach the level-up.
const LEVEL_UP_DROPS = LINKS_PER_LEVEL - 1
const COLUMNS = [0, 1, 2, 3, 4, 5, 6]

const reachLevelTwo = async (page: Page) => {
  await openGame(page)
  await playDrops(page, COLUMNS.slice(0, LEVEL_UP_DROPS))
  expect(
    (await page.evaluate(() => window.__DROPCHAIN__?.state()))?.level,
  ).toBe(2)
}

test.describe('flash in the game', () => {
  test('a level-up flashes once', async ({ page }) => {
    await withEffects(page, true)
    await reachLevelTwo(page)
    expect(await flashes(page)).toBe(1)
  })

  test('no flash before a level-up', async ({ page }) => {
    await withEffects(page, true)
    await openGame(page)
    await playDrops(page, COLUMNS.slice(0, LEVEL_UP_DROPS - 1))
    expect(await flashes(page)).toBe(0)
  })

  test('reduced effects: no flash on a level-up', async ({ page }) => {
    await withEffects(page, false)
    await reachLevelTwo(page)
    expect(await flashes(page)).toBe(0)
  })
})
