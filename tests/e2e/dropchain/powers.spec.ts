/**
 * The power roll through the real game: after a drop settles the roll
 * reveals and fires a power by itself, the board and score match what the
 * engine computes, and play then goes on as normal. The
 * rules themselves are unit-tested (lib/dropchain/powers.unit.spec.ts); this
 * only proves the scene, the director and the engine are wired together.
 */
import { expect, type Page } from '@playwright/test'
import { createState, drop } from '../../../lib/dropchain/engine'
import { EMPTY } from '../../../lib/dropchain/links'
import {
  type Cell,
  CellState,
  type Power,
  type Preset,
} from '../../../lib/dropchain/types'
import {
  isIdle,
  seedGame,
  settle,
  shareGame,
  sharedTest as test,
} from './dropchainHelpers'

const SEED = 1

/** A grid from 8 strings of 7 chars: '.' is empty, digits are cells. */
const gridOf = (rows: string[]) =>
  rows.map(row =>
    [...row].map(
      (ch): Cell =>
        ch === '.' ? [EMPTY, CellState.Clear] : [Number(ch), CellState.Merged],
    ),
  )

const BOARD = gridOf([
  '.......',
  '.......',
  '.......',
  '.......',
  '..5....',
  '.73.6..',
  '.258.4.',
  '1374526',
])

/** Stages `preset`, drops the link and waits for the replay to end. */
const stageAndDrop = async (page: Page, preset: Preset) => {
  await seedGame(page, SEED)
  await page.evaluate(p => window.__DROPCHAIN__?.stage(p), preset)
  await settle(page, async () => {
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  })
  return page.evaluate(() => ({
    state: window.__DROPCHAIN__?.state(),
    cues: window.__DROPCHAIN__?.powerCues(),
    wheel: window.__DROPCHAIN__?.dartboard(),
    mismatches: window.__DROPCHAIN__?.mismatches,
  }))
}

test.describe('the power roll in the game', () => {
  shareGame()

  const cases: { power: Power; cue: 'blast' | 'strike' | 'scramble' }[] = [
    { power: 'bomb', cue: 'blast' },
    { power: 'bolt', cue: 'strike' },
    { power: 'die', cue: 'scramble' },
  ]
  for (const { power, cue } of cases) {
    test(`a ${power} rolls, fires its cue and leaves the board as the engine computes`, async ({
      page,
    }) => {
      const preset: Preset = { grid: BOARD, pendingPower: power }
      const expected = drop(createState(SEED, preset)).state
      const shown = await stageAndDrop(page, preset)
      expect(shown.cues?.powerRoll).toBe(1)
      expect(shown.cues?.[cue]).toBe(1)
      // The dartboard's wheel stopped on the power the engine chose.
      expect(shown.wheel).toEqual({ landed: power, spins: 1 })
      expect(shown.state?.grid).toEqual(expected.grid)
      expect(shown.state?.score).toBe(expected.score)
      expect(shown.mismatches).toBe(0)
    })
  }

  test('after the roll play is back to normal: a plain link, then a drop is accepted', async ({
    page,
  }) => {
    const shown = await stageAndDrop(page, {
      grid: BOARD,
      pendingPower: 'bolt',
    })
    expect(shown.state?.pendingPower).toBeUndefined()
    expect(shown.state?.active?.value).toBeGreaterThanOrEqual(1)
    expect(await isIdle(page)).toBe(true)

    const accepted = page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    expect(await accepted).toBe(true)
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const after = await page.evaluate(() => ({
      state: window.__DROPCHAIN__?.state(),
      cues: window.__DROPCHAIN__?.powerCues(),
      mismatches: window.__DROPCHAIN__?.mismatches,
    }))
    // No second roll, nothing left pending, board and view agree.
    expect(after.cues?.powerRoll).toBe(1)
    expect(after.state?.pendingPower).toBeUndefined()
    expect(after.state?.gameOver).toBe(false)
    expect(after.mismatches).toBe(0)
  })

  test('reaching level 6 rolls a power in the same drop', async ({ page }) => {
    // A lone 1 scores, and linksDropped 34 at level 5 levels up.
    const preset: Preset = { level: 5, linksDropped: 34, queue: [1] }
    const expected = drop(createState(SEED, preset)).state
    const shown = await stageAndDrop(page, preset)
    expect(shown.state?.level).toBe(6)
    expect(shown.cues?.powerRoll).toBe(1)
    expect(shown.state?.grid).toEqual(expected.grid)
    expect(shown.state?.pendingPower).toBeUndefined()
    expect(shown.mismatches).toBe(0)
  })
})
