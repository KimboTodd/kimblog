import { expect, test } from '@playwright/test'
import { createState, drop } from '../../lib/dropchain/engine'
import {
  counter,
  getMismatches,
  getPhase,
  getState,
  isIdle,
  openGame,
  SCORING_SEED,
  settle,
  setUpCascade,
  startButtonPoint,
} from './dropchainHelpers'

test.describe('DropChain (Phaser)', () => {
  test('loads, renders a canvas and becomes ready', async ({ page }) => {
    await openGame(page)
    await expect(page).toHaveTitle('DropChain')
    expect(await getPhase(page)).toBe('title')
    expect(await getState(page)).toBeNull()
  })

  test('test API is off without ?e2e=1', async ({ page }) => {
    await page.goto('/dropchain')
    await expect(page.locator('canvas')).toBeVisible()
    // Give the game time to boot; the API must still be absent.
    await page.waitForTimeout(500)
    expect(await page.evaluate(() => '__DROPCHAIN__' in window)).toBe(false)
  })

  test('S starts a game and ↓ drops a link', async ({ page }) => {
    await openGame(page)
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

  test('a seeded game scores like the engine', async ({ page }) => {
    await openGame(page, SCORING_SEED)
    await settle(page, () => page.keyboard.press('s'))
    await settle(page, () => page.keyboard.press('ArrowDown'))

    const expected = drop(createState(SCORING_SEED)).state
    const state = await getState(page)
    expect(state?.score).toBeGreaterThan(0)
    expect(state).toEqual(expected)
    expect(await getMismatches(page)).toBe(0)
  })

  test('simultaneous chains break on separate beats, in order', async ({
    page,
  }) => {
    // Seed 5, spawn-column drops: the 5th drop's first step completes a row
    // chain (3,3) and a column chain (3,4)+(3,7) at once.
    await openGame(page, 5)
    await settle(page, () => page.keyboard.press('s'))
    let expected = createState(5)
    for (let i = 0; i < 4; i++) {
      await settle(page, () => page.keyboard.press('ArrowDown'))
      expected = drop(expected).state
    }
    const before = expected.score
    const last = drop(expected)
    const firstStep = last.events.find(e => e.type === 'scored')
    expect(firstStep?.type === 'scored' && firstStep.chains).toHaveLength(2)

    await settle(page, () => page.keyboard.press('ArrowDown'))
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats() ?? [])
    expect(beats[0]).toMatchObject({ combo: 1, axis: 'row' })
    expect(beats[0].cells).toEqual([{ x: 3, y: 3 }])
    expect(beats[1]).toMatchObject({ combo: 2, axis: 'column' })
    expect(beats[1].at).toBeGreaterThan(beats[0].at)
    // Every beat is its own combo count, across the whole cascade.
    expect(beats.map(b => b.combo)).toEqual(beats.map((_, i) => i + 1))
    // Honest points: the beats add up to the real score change.
    const state = await getState(page)
    expect(state).toEqual(last.state)
    expect(beats.reduce((n, b) => n + b.points, 0)).toBe(
      last.state.score - before,
    )
    expect(await getMismatches(page)).toBe(0)
  })

  test('input during a cascade: moves apply, drop fast-forwards once', async ({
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

    // A move during the cascade applies to the next link at once.
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      x => window.__DROPCHAIN__?.state()?.active?.x === x - 1,
      x,
    )
    expect(await isIdle(page)).toBe(false)

    // A drop fast-forwards the cascade instead of dropping again…
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction(() => window.__DROPCHAIN__?.fastForwards === 1)
    // …and another drop is rejected, not queued.
    const rejected = await counter(page, 'rejected')
    await page.keyboard.press('ArrowDown')
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.rejected ?? 0) > n,
      rejected,
    )
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle === true)
    const after = await getState(page)
    expect(after?.linksDropped).toBe(dropped?.linksDropped)
    expect(after?.active?.x).toBe(x - 1)
    expect(after?.score).toBe(dropped?.score)
    expect(await getMismatches(page)).toBe(0)
  })

  test('a blocked move is rejected with feedback', async ({ page }) => {
    await openGame(page)
    await settle(page, () => page.keyboard.press('s'))
    for (let i = 0; i < 3; i++) {
      await settle(page, () => page.keyboard.press('ArrowLeft'))
    }
    expect((await getState(page))?.active?.x).toBe(0)
    const rejected = await counter(page, 'rejected')
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.rejected ?? 0) > n,
      rejected,
    )
    expect((await getState(page))?.active?.x).toBe(0)
  })

  test('game over shows restart, and restart starts a new game', async ({
    page,
  }) => {
    test.setTimeout(60_000)
    await openGame(page, SCORING_SEED)
    await settle(page, () => page.keyboard.press('s'))
    // Dropping in the spawn column ends this seed's game in 13 drops.
    for (let i = 0; i < 20 && (await getPhase(page)) === 'playing'; i++) {
      await settle(page, () => page.keyboard.press('ArrowDown'))
    }
    expect(await getPhase(page)).toBe('over')
    expect((await getState(page))?.gameOver).toBe(true)
    expect(await getMismatches(page)).toBe(0)

    // Drops are ignored on the game-over screen.
    expect(await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))).toBe(
      false,
    )

    // The in-canvas RESTART button starts a new game.
    const restart = await startButtonPoint(page)
    await settle(page, () => page.mouse.click(restart.x, restart.y))
    expect(await getPhase(page)).toBe('playing')
    const state = await getState(page)
    expect(state?.score).toBe(0)
    expect(state?.linksDropped).toBe(1)
  })
})
