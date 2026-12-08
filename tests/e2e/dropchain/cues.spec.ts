/**
 * The scripted drop-and-cascade (seed 123, CASCADE_PLAN, last drop) must keep
 * producing the same engine beats and step points. Sound counts, shakes and
 * the ladder rate are the pure tests (ladder, cueSound, effects).
 */
import { expect } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { setUpCascade, shareGame, sharedTest as test } from './dropchainHelpers'

test.describe('scripted cascade', () => {
  shareGame()

  test('the scripted cascade drop plays the recorded beats and steps', async ({
    page,
  }) => {
    await setUpCascade(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const api = await page.evaluate(() => ({
      beats: window.__DROPCHAIN__?.beats().length,
      steps: window.__DROPCHAIN__?.score().steps,
    }))
    expect(api).toEqual({ beats: 6, steps: [10, 0, 20, 30, 50] })
  })
})
