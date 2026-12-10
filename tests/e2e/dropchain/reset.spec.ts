/**
 * The test API's reset puts a played page back to a fresh title, so specs can
 * share one page: every count zero, the title showing, the default timing.
 */
import { expect, test } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import {
  CHAIN_COLUMN,
  CHAIN_STAGE,
  openGame,
  playOut,
  stageAt,
} from './dropchainHelpers'

test('reset after a played cascade: title, counts at zero, timing back to default', async ({
  page,
}) => {
  await openGame(page)
  await stageAt(page, CHAIN_STAGE, CHAIN_COLUMN)
  await page.evaluate(() => {
    window.__DROPCHAIN__?.setTimingScale(0.05)
    window.__DROPCHAIN__?.act('drop')
  })
  await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
  await playOut(page)

  const after = await page.evaluate(() => {
    const api = window.__DROPCHAIN__
    api?.reset()
    return {
      phase: api?.phase,
      actions: api?.actions,
      rejected: api?.rejected,
      mismatches: api?.mismatches,
      effects: api?.effects(),
      soundsSilent: Object.values(api?.sounds() ?? {}).every(n => n === 0),
      fullscreen: api?.fullscreen(),
      beats: api?.beats(),
      pips: api?.pips(),
      state: api?.state(),
    }
  })
  expect(after).toEqual({
    phase: 'title',
    actions: 0,
    rejected: 0,
    mismatches: 0,
    effects: {
      reduced: false,
      shakes: 0,
      flashes: 0,
      glows: 0,
      particles: 0,
      vibrations: 0,
    },
    soundsSilent: true,
    fullscreen: { requested: 0 },
    beats: [],
    pips: { filled: 0, total: 7, warnings: 0 },
    state: null,
  })
})
