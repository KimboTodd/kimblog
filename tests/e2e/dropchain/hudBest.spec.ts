/**
 * The BEST column in the live game: it shows the saved high score and turns
 * to NEW BEST once the score passes it.
 */
import { expect, test } from '@playwright/test'
import { BESTS_KEY } from '../../../lib/dropchain/bests'
import { openGame } from './dropchainHelpers'

const SAVED = 5

test('BEST shows the saved score, then NEW BEST once the score passes it', async ({
  page,
}) => {
  await page.addInitScript(
    ([key, score]) =>
      localStorage.setItem(
        key as string,
        JSON.stringify({ score, longestChain: 1, bestDrop: 1, level: 1 }),
      ),
    [BESTS_KEY, SAVED],
  )
  await openGame(page)
  // A 1 and a 2 on the floor: a 3 dropped beside them scores a chain.
  await page.evaluate(() => {
    const api = window.__DROPCHAIN__
    const cell = (v: number) => [v, v ? 'merged' : 'clear']
    const grid = Array.from({ length: 8 }, (_, y) =>
      Array.from({ length: 7 }, (_, x) =>
        y === 7 && (x === 3 || x === 4) ? cell(x - 2) : cell(0),
      ),
    )
    api?.stage({ grid: grid as never, queue: [3, 5, 5] })
  })
  const best = () => page.evaluate(() => window.__DROPCHAIN__?.score().best)
  expect(await best()).toEqual({ label: 'BEST', value: SAVED })

  await page.evaluate(() => {
    window.__DROPCHAIN__?.act('left')
    window.__DROPCHAIN__?.act('drop')
  })
  await page.waitForFunction(
    () => window.__DROPCHAIN__?.score().best.label === 'NEW BEST',
  )
  expect(await best()).toEqual({ label: 'NEW BEST', value: SAVED })
})
