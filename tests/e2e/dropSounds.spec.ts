/**
 * Drop sounds: the move tick decision (pure), then the sound counters in the
 * real game: a drop is three beats (move, fall, land); a cascade adds a fall
 * per falling group.
 */
import { expect, type Page, test } from '@playwright/test'
import {
  MOVE_TICK_GAIN,
  MOVE_TICK_RATE,
  shouldTickMove,
} from '../../game/dropchain/sound/cueSound'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { openGame, QUIET_SEED, settle, setUpCascade } from './dropchainHelpers'

test.describe('move tick (pure)', () => {
  test('ticks only for a real column change', () => {
    expect(shouldTickMove(3, 4)).toBe(true)
    expect(shouldTickMove(3, 2)).toBe(true)
    expect(shouldTickMove(3, 3)).toBe(false)
  })

  test('is the step sound higher and quieter', () => {
    expect(MOVE_TICK_RATE).toBeGreaterThan(1)
    expect(MOVE_TICK_GAIN).toBeLessThan(1)
  })
})

const sounds = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.sounds())

const press = (page: Page, key: string) =>
  settle(page, () => page.keyboard.press(key))

test.describe('drop sounds in the game', () => {
  test('a move ticks, a blocked move does not, a drop is move + fall + land', async ({
    page,
  }) => {
    await openGame(page, QUIET_SEED)
    await press(page, 'KeyS')
    await page.waitForFunction(() => window.__DROPCHAIN__?.state()?.active)
    // Walk to the left wall: every real move ticks, then repeats do not.
    // The spawn column is never 0 for the quiet seed (checked below).
    const x = await page.evaluate(
      () => window.__DROPCHAIN__?.state()?.active?.x,
    )
    const base = await sounds(page)
    await press(page, 'ArrowLeft')
    expect((await sounds(page))?.move).toBe((base?.move ?? 0) + 1)
    for (let i = 1; i < (x ?? 0); i++) await press(page, 'ArrowLeft')
    const atWall = await sounds(page)
    expect(
      await page.evaluate(() => window.__DROPCHAIN__?.state()?.active?.x),
    ).toBe(0)
    // A blocked move is rejected (nudged), not accepted: wait on that.
    const rejected = await page.evaluate(
      () => window.__DROPCHAIN__?.rejected ?? 0,
    )
    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      n => (window.__DROPCHAIN__?.rejected ?? 0) > n,
      rejected,
    )
    expect((await sounds(page))?.move).toBe(atWall?.move)

    const before = await sounds(page)
    await press(page, 'ArrowDown')
    const after = await sounds(page)
    expect(after?.move).toBe(before?.move)
    expect(after?.step).toBe((before?.step ?? 0) + 1)
    expect(after?.land).toBe((before?.land ?? 0) + 1)
  })

  test('a cascade adds one fall sound per falling group', async ({ page }) => {
    await setUpCascade(page)
    const before = await sounds(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const after = await sounds(page)
    // The drop's own fall sound plus one per scored step that made blocks fall.
    const groups = (after?.step ?? 0) - (before?.step ?? 0) - 1
    expect(groups).toBeGreaterThanOrEqual(1)
    expect((after?.land ?? 0) - (before?.land ?? 0)).toBe(1)
  })
})
