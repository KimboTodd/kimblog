import { expect } from '@playwright/test'
import { createState, drop } from '../../../lib/dropchain/engine'
import {
  CHAIN_COLUMN,
  CHAIN_STAGE,
  counter,
  getMismatches,
  getPhase,
  getState,
  isIdle,
  playDrops,
  playOut,
  SCORING_SEED,
  seedGame,
  settle,
  shareGame,
  stageAt,
  startButtonPoint,
  sharedTest as test,
} from './dropchainHelpers'

test.describe('DropChain (Phaser)', () => {
  shareGame()

  test('S starts a game, ← moves and ↓ drops a link', async ({ page }) => {
    await seedGame(page)
    await settle(page, () => page.keyboard.press('s'))
    expect(await getPhase(page)).toBe('playing')
    expect((await getState(page))?.linksDropped).toBe(1)

    await settle(page, () => page.keyboard.press('ArrowLeft'))
    expect((await getState(page))?.active?.x).toBe(2)

    await settle(page, () => page.keyboard.press('ArrowDown'))
    const state = await getState(page)
    expect(state?.linksDropped).toBe(2)
    expect(state?.grid[7][2][0]).toBeGreaterThan(0)
    expect(await getMismatches(page)).toBe(0)
  })

  test('a drop made during a cascade is queued and lands after it', async ({
    page,
  }) => {
    await seedGame(page)
    await stageAt(page, CHAIN_STAGE, CHAIN_COLUMN)
    // Real speed, so the 3-chain is still playing for the second press.
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(1))
    const before = await getState(page)
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === false)
    const dropped = await getState(page)
    expect(dropped?.linksDropped).toBe((before?.linksDropped ?? 0) + 1)

    // Queued, not rejected and not sped up: the replay still runs.
    const rejected = await counter(page, 'rejected')
    // Read in the same page task, so a slow machine cannot finish the cascade between.
    const queued = await page.evaluate(() => {
      const api = window.__DROPCHAIN__
      return {
        accepted: api?.act('drop'),
        idle: api?.idle,
        linksDropped: api?.state()?.linksDropped,
      }
    })
    expect(queued).toEqual({
      accepted: true,
      idle: false,
      linksDropped: dropped?.linksDropped,
    })

    // Once the cascade ends the queued drop runs on the real state.
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.state()?.linksDropped ?? 0) > n,
      dropped?.linksDropped ?? 0,
    )
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === true)
    expect((await getState(page))?.linksDropped).toBe(
      (dropped?.linksDropped ?? 0) + 1,
    )
    expect(await counter(page, 'rejected')).toBe(rejected)
    expect(await getMismatches(page)).toBe(0)
  })

  test('a blocked move is rejected with feedback', async ({ page }) => {
    await seedGame(page)
    await playDrops(page, [])
    await page.evaluate(() => {
      for (let i = 0; i < 3; i++) window.__DROPCHAIN__?.act('left')
    })
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === true)
    expect((await getState(page))?.active?.x).toBe(0)
    const rejected = await counter(page, 'rejected')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.rejected ?? 0) > n,
      rejected,
    )
    expect((await getState(page))?.active?.x).toBe(0)
  })

  test('after game over, drops are ignored and RESTART starts a new game', async ({
    page,
  }) => {
    await seedGame(page, SCORING_SEED)
    await playOut(page)
    expect(await getPhase(page)).toBe('over')
    expect(await getMismatches(page)).toBe(0)

    expect(await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))).toBe(
      false,
    )

    const restart = await startButtonPoint(page)
    await settle(page, () => page.mouse.click(restart.x, restart.y))
    expect(await getPhase(page)).toBe('playing')
    const state = await getState(page)
    expect(state?.score).toBe(0)
    expect(state?.linksDropped).toBe(1)
  })
})
