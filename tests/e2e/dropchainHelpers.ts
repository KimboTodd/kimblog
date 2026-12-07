import { expect, type Page } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import {
  cellCenterX,
  cellCenterY,
  GAME_HEIGHT,
  GAME_WIDTH,
  HELP_BUTTON,
  START_BUTTON,
} from '../../game/dropchain/view/layout'

/** Seed 79, always dropping in the spawn column: scores on the 1st drop. */
export const SCORING_SEED = 79
/** Seed 1: the first link is a (5), so a lone landing never scores. */
export const QUIET_SEED = 1

/**
 * Seed 123: dropping in these columns makes the last drop a 5-beat cascade
 * (about 3 s at real speed), long enough to send input while it plays.
 */
export const CASCADE_SEED = 123
export const CASCADE_PLAN = [4, 0, 3, 6, 2, 5]

/**
 * Starts a game and drops in each column of `plan` through the test API,
 * waiting for `idle` after each drop. Setup only: key and tap handling have
 * their own tests. With `untilOver`, keeps dropping in the spawn column
 * (at most 50 drops) until the game ends.
 */
export const playDrops = (
  page: Page,
  plan: number[],
  { untilOver = false } = {},
) =>
  page.evaluate(
    async ({ plan, untilOver }) => {
      const api = window.__DROPCHAIN__
      if (!api) throw new Error('no test API')
      const idle = () =>
        new Promise<void>(resolve => {
          const check = () =>
            api.idle ? resolve() : requestAnimationFrame(check)
          check()
        })
      const aim = (column: number) => {
        for (let i = 0; i < 7; i++) {
          const x = api.state()?.active?.x ?? column
          if (x === column) return
          api.act(x < column ? 'right' : 'left')
        }
      }
      api.act('start')
      for (const column of plan) {
        aim(column)
        api.act('drop')
        await idle()
      }
      for (let i = 0; untilOver && i < 50 && api.phase === 'playing'; i++) {
        api.act('drop')
        await idle()
      }
    },
    { plan, untilOver },
  )

/**
 * Starts seed 123 and plays every drop of CASCADE_PLAN but the last (fast),
 * then aims the last link and switches animations to real speed.
 */
export const setUpCascade = async (page: Page) => {
  await openGame(page, CASCADE_SEED)
  await playDrops(page, CASCADE_PLAN.slice(0, -1))
  const last = CASCADE_PLAN[CASCADE_PLAN.length - 1]
  await page.evaluate(column => {
    const api = window.__DROPCHAIN__
    if (!api) throw new Error('no test API')
    for (let i = 0; i < 7; i++) {
      const x = api.state()?.active?.x ?? column
      if (x === column) break
      api.act(x < column ? 'right' : 'left')
    }
    api.setTimingScale(1)
  }, last)
}

/** Reads one of the test API's counters. */
export const counter = (
  page: Page,
  name: 'actions' | 'fastForwards' | 'rejected',
) => page.evaluate(n => window.__DROPCHAIN__?.[n] ?? 0, name)

export const isIdle = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.idle)

/** Opens the game with the test API and seeds the first game. */
export const openGame = async (page: Page, seed = QUIET_SEED) => {
  await page.goto('/dropchain?e2e=1')
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForFunction(() => window.__DROPCHAIN__?.ready === true)
  await page.evaluate(s => window.__DROPCHAIN__?.seed(s), seed)
}

export const getState = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.state() ?? null)

export const getPhase = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.phase)

export const getMismatches = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.mismatches)

/**
 * Runs `input` (a key press or tap), waits until the game accepted it, then
 * until its replay finished. Phaser handles keys on the next frame, so
 * waiting for `idle` alone could pass before the input is even seen.
 */
export const settle = async (page: Page, input: () => Promise<void>) => {
  const before = await page.evaluate(() => window.__DROPCHAIN__?.actions ?? 0)
  await input()
  await page.waitForFunction(
    n => (window.__DROPCHAIN__?.actions ?? 0) > n && window.__DROPCHAIN__.idle,
    before,
  )
}

/** Logical game coordinates (720×1280) → page coordinates on the canvas. */
export const toPage = async (page: Page, x: number, y: number) => {
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('canvas has no box')
  return {
    x: box.x + (x * box.width) / GAME_WIDTH,
    y: box.y + (y * box.height) / GAME_HEIGHT,
  }
}

/** Center of a board column (in the middle of the board). */
export const columnPoint = (page: Page, column: number) =>
  toPage(page, cellCenterX(column), cellCenterY(4))

/** The overlay's START/RESTART button (see view/Hud.ts). */
export const startButtonPoint = (page: Page) =>
  toPage(page, START_BUTTON.x, START_BUTTON.y)

/** The top bar's "?" (how to play) button. */
export const helpButtonPoint = (page: Page) =>
  toPage(page, HELP_BUTTON.x, HELP_BUTTON.y)

/** CSS pixels per logical game pixel (after FIT scaling). */
export const cssScale = async (page: Page) => {
  const box = await page.locator('canvas').boundingBox()
  if (!box) throw new Error('canvas has no box')
  return box.width / GAME_WIDTH
}
