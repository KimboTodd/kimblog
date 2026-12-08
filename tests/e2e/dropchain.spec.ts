import { expect, test } from '@playwright/test'
import { createState, drop } from '../../lib/dropchain/engine'
import {
  CASCADE_SEED,
  counter,
  getMismatches,
  getPhase,
  getState,
  isIdle,
  openGame,
  playDrops,
  SCORING_SEED,
  settle,
  setUpCascade,
  startButtonPoint,
} from './dropchainHelpers'

test.describe('DropChain (Phaser)', () => {
  test('S starts a game, ← moves and ↓ drops a link', async ({ page }) => {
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

  test('simultaneous chains break on separate beats that add up to the score', async ({
    page,
  }) => {
    // Seed 5, spawn-column drops: the 5th drop's first step completes a row
    // chain and a column chain at once. Which beat comes first is
    // beatsOf's rule (replay.spec.ts); here: the scene shows them apart.
    await openGame(page, 5)
    await playDrops(page, [3, 3, 3, 3])
    let expected = createState(5)
    for (let i = 0; i < 4; i++) expected = drop(expected).state
    const before = expected.score
    const last = drop(expected)
    const firstStep = last.events.find(e => e.type === 'scored')
    expect(firstStep?.type === 'scored' && firstStep.chains).toHaveLength(2)

    await settle(page, () => page.keyboard.press('ArrowDown'))
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats() ?? [])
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
    await openGame(page, CASCADE_SEED)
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
    await openGame(page, SCORING_SEED)
    await playDrops(page, [], { untilOver: true })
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
