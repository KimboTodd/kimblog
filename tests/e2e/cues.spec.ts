/**
 * The cue-driven sound and effects (see game/dropchain/cues.ts): one scripted
 * drop-and-cascade must keep producing the same counters. The numbers were
 * recorded before sound and effects moved out of the scene.
 */
import { expect, test } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { setUpCascade } from './dropchainHelpers'

test('the scripted cascade drop plays the recorded cues', async ({ page }) => {
  await setUpCascade(page)
  const read = () =>
    page.evaluate(() => {
      const api = window.__DROPCHAIN__
      if (!api) throw new Error('no test API')
      const { shakes, flashes } = api.effects()
      return { sounds: api.sounds(), shakes, flashes }
    })
  const before = await read()
  await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
  const after = await read()
  const delta = {
    sounds: Object.fromEntries(
      Object.entries(after.sounds).map(([k, v]) => [
        k,
        v - before.sounds[k as keyof typeof before.sounds],
      ]),
    ),
    shakes: after.shakes - before.shakes,
    flashes: after.flashes - before.flashes,
  }
  const api = await page.evaluate(() => ({
    beats: window.__DROPCHAIN__?.beats().length,
    ladder: window.__DROPCHAIN__?.ladder(),
    steps: window.__DROPCHAIN__?.score().steps,
  }))
  // Recorded on main before the refactor (seed 123, CASCADE_PLAN, last drop).
  expect(delta).toEqual({
    // Fall + land; one ladder note per scored beat (no commit chime); one push warning.
    sounds: { step: 2, land: 1, score: 6, gameOver: 0, move: 0, warn: 1 },
    // Row push + a chain shake on each beat from the third link on.
    shakes: 4,
    flashes: 1,
  })
  expect(after.sounds).toEqual({
    step: 7,
    land: 6,
    score: 7,
    gameOver: 0,
    move: 10,
    warn: 1,
  })
  expect(api).toEqual({
    beats: 6,
    ladder: { beat: 5, step: 4, rate: 1.2599210498948732 },
    steps: [10, 0, 20, 30, 50],
  })
})
