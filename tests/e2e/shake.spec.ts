/**
 * Trauma shake: the pure presets and the board offset stay capped, and the live
 * game shakes on a row push, a 3-chain and game over, but not with reduced
 * effects. Tests count `effects().shakes` instead of looking at pixels.
 */
import { expect, type Page } from '@playwright/test'
import {
  EFFECTS_KEY,
  MAX_SHAKE_INTENSITY,
  MAX_SHAKE_MS,
  MAX_SHAKE_PX,
  type ShakeKind,
  shakeFor,
  shakeVector,
} from '../../game/dropchain/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import {
  openGame,
  playDrops,
  seedGame,
  setUpCascade,
  shareGame,
  sharedTest as test,
} from './dropchainHelpers'

test.describe('shakeFor (pure)', () => {
  const kinds: ShakeKind[] = ['rowPush', 'chain', 'gameOver']

  test('every shake is short and capped', () => {
    for (const kind of kinds) {
      const { duration, intensity } = shakeFor(kind)
      expect(duration, kind).toBeGreaterThan(0)
      expect(duration, kind).toBeLessThanOrEqual(MAX_SHAKE_MS)
      expect(intensity, kind).toBeGreaterThan(0)
      expect(intensity, kind).toBeLessThanOrEqual(MAX_SHAKE_INTENSITY)
    }
  })

  test('game over shakes hardest, a chain gently', () => {
    expect(shakeFor('gameOver').intensity).toBeGreaterThan(
      shakeFor('chain').intensity,
    )
  })
})

test.describe('shakeVector (pure)', () => {
  const kinds: ShakeKind[] = ['rowPush', 'chain', 'gameOver']
  const sizes = [
    { width: 720, height: 1180 },
    { width: 1180, height: 882 },
  ]

  test('no shake moves the board more than 6 px on either axis', () => {
    for (const kind of kinds) {
      for (const { width, height } of sizes) {
        const { x, y } = shakeVector(kind, width, height)
        expect(x * width, `${kind} x`).toBeLessThanOrEqual(MAX_SHAKE_PX)
        expect(y * height, `${kind} y`).toBeLessThanOrEqual(MAX_SHAKE_PX)
        expect(x).toBeGreaterThan(0)
        expect(y).toBeGreaterThan(0)
      }
    }
  })
})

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

  test('starts with no shakes', async ({ page }) => {
    await seedGame(page)
    expect(await shakes(page)).toBe(0)
  })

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

  test('effects on: a 3-chain and game over shake; reduced effects: nothing does', async ({
    page,
    browser,
  }) => {
    await setUpCascade(page)
    const before = await shakes(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    expect(beats?.some(b => b.combo >= 3)).toBe(true)
    expect(await shakes(page)).toBeGreaterThan(before)

    // A fresh game on the same page (reset: counts zero), played to game over.
    await page.evaluate(() => window.__DROPCHAIN__?.reset())
    await seedGame(page)
    await playDrops(page, [], { untilOver: true })
    expect(await page.evaluate(() => window.__DROPCHAIN__?.phase)).toBe('over')
    expect(await shakes(page)).toBeGreaterThanOrEqual(2)

    // Reduced effects, in a context of its own (the saved choice is shared
    // by pages of a context): the same cascade and game over.
    const reducedContext = await browser.newContext()
    const reduced = await reducedContext.newPage()
    await withEffects(reduced, false)
    await openGame(reduced, null)
    await setUpCascade(reduced)
    await reduced.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await reduced.waitForFunction(() => window.__DROPCHAIN__?.idle)
    await reduced.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.05))
    await playDrops(reduced, [], { untilOver: true })
    expect(await reduced.evaluate(() => window.__DROPCHAIN__?.phase)).toBe(
      'over',
    )
    expect(await shakes(reduced)).toBe(0)
    await reducedContext.close()
  })
})
