/**
 * Level-up flash in the live game: flashes on a level-up unless effects are
 * reduced. Tests count `effects().flashes` instead of looking at pixels.
 */
import { expect, type Page, test } from '@playwright/test'
import { EFFECTS_KEY } from '../../../game/dropchain/fx/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import {
  dropAndSettle,
  LEVEL_UP_STAGE,
  openGame,
  stageAt,
} from './dropchainHelpers'

const flashes = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().flashes ?? 0)

const withEffects = async (page: Page, on: boolean) => {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [EFFECTS_KEY, String(!on)],
  )
}

const reachLevelTwo = async (page: Page) => {
  await openGame(page)
  await stageAt(page, LEVEL_UP_STAGE)
  await dropAndSettle(page)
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

  test('reduced effects: no flash on a level-up', async ({ page }) => {
    await withEffects(page, false)
    await reachLevelTwo(page)
    expect(await flashes(page)).toBe(0)
  })
})
