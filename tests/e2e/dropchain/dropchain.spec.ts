import { expect } from '@playwright/test'
import { createState, drop } from '../../../lib/dropchain/engine'
import {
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
  setUpCascade,
  shareGame,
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

  test('input during a cascade: moves and drops are ignored', async ({
    page,
  }) => {
    await setUpCascade(page)
    const before = await getState(page)
    expect(before?.active?.x).toBe(5)
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === false)
    const dropped = await getState(page)
    expect(dropped?.linksDropped).toBe((before?.linksDropped ?? 0) + 1)
    const x = dropped?.active?.x ?? 0

    // A move during the cascade is ignored too (the nudge counts as rejected).
    const rejectedMove = await counter(page, 'rejected')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.rejected ?? 0) > n,
      rejectedMove,
    )
    expect(await isIdle(page)).toBe(false)

    // A drop during the cascade is ignored, not queued or sped up.
    const rejected = await counter(page, 'rejected')
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.rejected ?? 0) > n,
      rejected,
    )
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === true)
    const after = await getState(page)
    expect(after?.linksDropped).toBe(dropped?.linksDropped)
    expect(after?.active?.x).toBe(x)
    expect(after?.score).toBe(dropped?.score)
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
