import { expect, type Page } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import {
  cellCenterX,
  cellCenterY,
  GAME_HEIGHT,
  GAME_WIDTH,
  START_BUTTON,
} from '../../game/dropchain/view/layout'

/** Seed 79, always dropping in the spawn column: scores on the 1st drop. */
export const SCORING_SEED = 79
/** Seed 1: the first link is a (5), so a lone landing never scores. */
export const QUIET_SEED = 1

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
