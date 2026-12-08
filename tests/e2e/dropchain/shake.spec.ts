/**
 * Cue to shake wiring in the live game: a row push, a 3-chain and game over
 * each start a shake, and none does with reduced effects. The presets and the
 * offset cap are unit-tested in fx/effects.unit.spec.ts. Tests count
 * `effects().shakes` instead of looking at pixels, and play at the default
 * fast timing (no test needs the real-speed cascade).
 */

import { expect, type Page } from '@playwright/test'
import { EFFECTS_KEY } from '../../../game/dropchain/fx/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import {
  CASCADE_PLAN,
  CASCADE_SEED,
  playDrops,
  seedGame,
  shareGame,
  sharedTest as test,
} from './dropchainHelpers'

const shakes = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().shakes ?? 0)

/** Starts every page with effects on or off (a saved choice). */
const withEffects = async (page: Page, on: boolean) => {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [EFFECTS_KEY, String(!on)],
  )
}

test.describe('shake in the game', () => {
  shareGame(page => withEffects(page, true))

  test('a row push shakes once', async ({ page }) => {
    await seedGame(page)
    // Six quiet drops in distinct columns end with the first row push.
    await playDrops(page, [0, 1, 2, 3, 4, 5])
    expect(await page.evaluate(() => window.__DROPCHAIN__?.pips())).toEqual({
      filled: 0,
      total: 7,
      warnings: 1,
    })
    expect(await shakes(page)).toBe(1)
  })

  test('a 3-chain shakes', async ({ page }) => {
    await seedGame(page, CASCADE_SEED)
    await playDrops(page, CASCADE_PLAN)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    expect(beats?.some(b => b.combo >= 3)).toBe(true)
    expect(await shakes(page)).toBeGreaterThan(0)
  })

  test('game over shakes', async ({ page }) => {
    await seedGame(page)
    await playDrops(page, [], { untilOver: true })
    expect(await page.evaluate(() => window.__DROPCHAIN__?.phase)).toBe('over')
    expect(await shakes(page)).toBeGreaterThan(0)
  })
})

test.describe('shake with reduced effects', () => {
  shareGame(page => withEffects(page, false))

  test('a 3-chain and game over do not shake', async ({ page }) => {
    await seedGame(page, CASCADE_SEED)
    await playDrops(page, CASCADE_PLAN)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    expect(beats?.some(b => b.combo >= 3)).toBe(true)

    await page.evaluate(() => window.__DROPCHAIN__?.reset())
    await seedGame(page)
    await playDrops(page, [], { untilOver: true })
    expect(await page.evaluate(() => window.__DROPCHAIN__?.phase)).toBe('over')
    expect(await shakes(page)).toBe(0)
  })
})
