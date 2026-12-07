/**
 * Personal bests in the live game: saved at game over, shown on the overlay
 * and kept across a reload.
 */
import { expect, type Page, test } from '@playwright/test'
import { BESTS_KEY } from '../../lib/dropchain/bests'
import { openGame, playDrops, SCORING_SEED } from './dropchainHelpers'

const stored = (page: Page) =>
  page.evaluate(k => localStorage.getItem(k), BESTS_KEY)

const playToGameOver = async (page: Page) => {
  await openGame(page, SCORING_SEED)
  await playDrops(page, [], { untilOver: true })
  await page.waitForFunction(() => window.__DROPCHAIN__?.bests() != null)
}

test('game over saves this run and exposes the merge', async ({ page }) => {
  await playToGameOver(page)
  const info = await page.evaluate(() => window.__DROPCHAIN__?.bests())
  const score = await page.evaluate(() => window.__DROPCHAIN__?.state()?.score)
  expect(info?.run.score).toBe(score)
  expect(info?.run.score).toBeGreaterThan(0)
  expect(info?.run.longestChain).toBeGreaterThan(0)
  expect(info?.run.bestDrop).toBeGreaterThan(0)
  expect(info?.deltas.score.isNewBest).toBe(true)
  expect(JSON.parse((await stored(page)) ?? 'null')).toEqual(info?.bests)
})

test('the high score persists across a reload and a lower run keeps it', async ({
  page,
}) => {
  await playToGameOver(page)
  const first = JSON.parse((await stored(page)) ?? 'null')
  await page.reload()
  expect(JSON.parse((await stored(page)) ?? 'null')).toEqual(first)

  // Same seed, same moves: an identical run is not a new best.
  await playToGameOver(page)
  const info = await page.evaluate(() => window.__DROPCHAIN__?.bests())
  expect(info?.deltas.score).toEqual({ delta: 0, isNewBest: false })
  expect(info?.bests.score).toBe(first.score)
})

test('a corrupt stored value does not stop the game and is replaced', async ({
  page,
}) => {
  await page.addInitScript(k => localStorage.setItem(k, '{not json'), BESTS_KEY)
  await playToGameOver(page)
  const info = await page.evaluate(() => window.__DROPCHAIN__?.bests())
  expect(info?.deltas.score.isNewBest).toBe(true)
  expect(JSON.parse((await stored(page)) ?? 'null')).toEqual(info?.bests)
})

test('unavailable storage does not crash the game', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked')
      },
    })
  })
  await playToGameOver(page)
  expect(await page.evaluate(() => window.__DROPCHAIN__?.phase)).toBe('over')
})
