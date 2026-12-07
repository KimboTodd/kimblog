/**
 * Trauma shake: the pure presets stay capped, and the live game shakes on a
 * row push, a 3-chain and game over, but not with reduced effects. Tests
 * count `effects().shakes` instead of looking at pixels.
 */
import { expect, type Page, test } from '@playwright/test'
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
import { openGame, playDrops, setUpCascade } from './dropchainHelpers'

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

  test('keeps the preset where it is already under the cap', () => {
    const { x } = shakeVector('chain', 720, 1180)
    expect(x).toBe(shakeFor('chain').intensity)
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

/** Starts sampling both camera offsets every frame; read the peaks with `peaks`. */
const startSampling = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __peaks?: Record<string, number> }
    const peaks = { board: 0, hud: 0 }
    w.__peaks = peaks
    const tick = () => {
      const api = window.__DROPCHAIN__
      if (!api) return
      const b = api.boardOffset()
      const h = api.hudOffset()
      peaks.board = Math.max(peaks.board, Math.abs(b.x), Math.abs(b.y))
      peaks.hud = Math.max(peaks.hud, Math.abs(h.x), Math.abs(h.y))
      requestAnimationFrame(tick)
    }
    tick()
  })

const peaks = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __peaks: { board: number; hud: number } })
        .__peaks,
  )

test.describe('only the board shakes', () => {
  test('a 3-chain moves the board camera, never the HUD camera', async ({
    page,
  }) => {
    await withEffects(page, true)
    await setUpCascade(page)
    await startSampling(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    // The shake may outlast the replay by a few frames.
    await page.waitForFunction(() => {
      const o = window.__DROPCHAIN__?.boardOffset()
      return o?.x === 0 && o?.y === 0
    })
    const { board, hud } = await peaks(page)
    expect(board).toBeGreaterThan(0)
    expect(board).toBeLessThanOrEqual(MAX_SHAKE_PX)
    expect(hud).toBe(0)
  })

  test('a row push moves the board camera, never the HUD camera', async ({
    page,
  }) => {
    await withEffects(page, true)
    await openGame(page)
    await startSampling(page)
    await playDrops(page, [0, 1, 2, 3, 4, 5])
    await page.waitForFunction(() => {
      const o = window.__DROPCHAIN__?.boardOffset()
      return o?.x === 0 && o?.y === 0
    })
    expect(await shakes(page)).toBe(1)
    const { board, hud } = await peaks(page)
    expect(board).toBeGreaterThan(0)
    expect(board).toBeLessThanOrEqual(MAX_SHAKE_PX)
    expect(hud).toBe(0)
  })
})

test.describe('shake in the game', () => {
  test('starts with no shakes', async ({ page }) => {
    await withEffects(page, true)
    await openGame(page)
    expect(await shakes(page)).toBe(0)
  })

  test('a row push shakes once', async ({ page }) => {
    await withEffects(page, true)
    await openGame(page)
    // Six quiet drops in distinct columns end with the first row push.
    await playDrops(page, [0, 1, 2, 3, 4, 5])
    expect(await page.evaluate(() => window.__DROPCHAIN__?.pips())).toEqual({
      filled: 0,
      total: 7,
      warnings: 1,
    })
    expect(await shakes(page)).toBe(1)
  })

  test('a chain of 3 shakes', async ({ page }) => {
    await withEffects(page, true)
    await setUpCascade(page)
    const before = await shakes(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    expect(beats?.some(b => b.combo >= 3)).toBe(true)
    expect(await shakes(page)).toBeGreaterThan(before)
  })

  test('game over shakes', async ({ page }) => {
    await withEffects(page, true)
    await openGame(page)
    await playDrops(page, [], { untilOver: true })
    expect(await page.evaluate(() => window.__DROPCHAIN__?.phase)).toBe('over')
    expect(await shakes(page)).toBeGreaterThanOrEqual(2)
  })

  test('reduced effects: nothing shakes', async ({ page }) => {
    await withEffects(page, false)
    await setUpCascade(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.05))
    await playDrops(page, [], { untilOver: true })
    expect(await page.evaluate(() => window.__DROPCHAIN__?.phase)).toBe('over')
    expect(await shakes(page)).toBe(0)
  })
})
