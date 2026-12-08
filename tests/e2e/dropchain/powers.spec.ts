/**
 * Power pieces through the real game: a staged piece, dropped, fires its
 * effect, and the board, score and meter match what the engine computes. The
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
import { seedGame, shareGame, sharedTest as test } from './dropchainHelpers'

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

/** Stages `preset`, drops the staged link and waits for the replay to end. */
const stageAndDrop = async (page: Page, preset: Preset) => {
  await seedGame(page, SEED)
  await page.evaluate(p => window.__DROPCHAIN__?.stage(p), preset)
  const before = await page.evaluate(() => window.__DROPCHAIN__?.actions ?? 0)
  await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  await page.waitForFunction(
    n => (window.__DROPCHAIN__?.actions ?? 0) > n && window.__DROPCHAIN__.idle,
    before,
  )
  return page.evaluate(() => ({
    state: window.__DROPCHAIN__?.state(),
    cues: window.__DROPCHAIN__?.powerCues(),
    dice: window.__DROPCHAIN__?.dice(),
    mismatches: window.__DROPCHAIN__?.mismatches,
  }))
}

test.describe('power pieces in the game', () => {
  shareGame()

  const cases: { power: Power; cue: 'blast' | 'strike' | 'scramble' }[] = [
    { power: 'bomb', cue: 'blast' },
    { power: 'bolt', cue: 'strike' },
    { power: 'die', cue: 'scramble' },
  ]
  for (const { power, cue } of cases) {
    test(`a ${power} fires its cue and leaves the board as the engine computes`, async ({
      page,
    }) => {
      const preset: Preset = { grid: BOARD, power, level: 6, linksDropped: 8 }
      const expected = drop(createState(SEED, preset)).state
      const shown = await stageAndDrop(page, preset)
      expect(shown.cues?.[cue]).toBe(1)
      expect(shown.state?.grid).toEqual(expected.grid)
      expect(shown.state?.score).toBe(expected.score)
      expect(shown.mismatches).toBe(0)
      // The piece is spent: the meter starts over.
      expect(shown.dice).toEqual({ filled: 0, total: 5, full: false })
    })
  }

  test('reaching level 6 fills the dice and stages a power piece', async ({
    page,
  }) => {
    // A lone 1 scores, and linksDropped 35 at level 5 levels up.
    const preset: Preset = { level: 5, linksDropped: 34, queue: [1] }
    const expected = drop(createState(SEED, preset)).state
    const shown = await stageAndDrop(page, preset)
    expect(expected.active?.power).toBeDefined()
    expect(shown.state?.active?.power).toBe(expected.active?.power)
    expect(shown.cues?.powerReady).toBe(1)
    expect(shown.dice).toEqual({ filled: 5, total: 5, full: true })
    expect(shown.mismatches).toBe(0)
  })
})
