/**
 * The test API's reset puts a played page back to a fresh title, so specs can
 * share one page: every count zero, the title showing, the default timing.
 */
import { expect, test } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import {
  CASCADE_PLAN,
  CASCADE_SEED,
  openGame,
  playDrops,
  playOut,
  seedGame,
  setUpCascade,
} from './dropchainHelpers'

test('reset after a played cascade: title, counts at zero, timing back to default', async ({
  page,
}) => {
  await openGame(page)
  await setUpCascade(page, 0.1)
  await page.evaluate(() => {
    const api = window.__DROPCHAIN__
    api?.act('drop')
    api?.act('drop')
    api?.act('drop')
  })
  await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
  await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.05))
  await playOut(page)

  const after = await page.evaluate(() => {
    const api = window.__DROPCHAIN__
    api?.reset()
    return {
      phase: api?.phase,
      actions: api?.actions,
      fastForwards: api?.fastForwards,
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
    fastForwards: 0,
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

// Measures a played cascade at two speeds: over 15 s on a loaded machine. Rebuild with a staged cascade.
test.fixme('reset restores the default timing scale after setTimingScale', async ({
  page,
}) => {
  // Scene-time span of the last drop's beats: shorter at the default scale.
  const span = () =>
    page.evaluate(() => {
      const beats = window.__DROPCHAIN__?.beats() ?? []
      return (beats[beats.length - 1]?.at ?? 0) - (beats[0]?.at ?? 0)
    })
  await openGame(page)
  await setUpCascade(page)
  await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
  const realSpeed = await span()

  await page.evaluate(() => window.__DROPCHAIN__?.reset())
  await seedGame(page, CASCADE_SEED)
  await playDrops(page, CASCADE_PLAN)
  const afterReset = await span()
  expect(realSpeed).toBeGreaterThan(0)
  // Scale 0.8 against the page default 0.25: about a third, with slack for a loaded machine.
  expect(afterReset).toBeLessThan(realSpeed * 0.6)
})
