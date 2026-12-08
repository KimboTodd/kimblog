/**
 * Scored-cell particles: the pure counts, caps and tints, then the live
 * game, which bursts on each scored beat. Reduced effects and the glow setting
 * share the pure `glowEnabled` gate (glow.spec.ts). Tests count
 * `effects().particles`, not pixels.
 */
import { expect, type Page } from '@playwright/test'
import {
  burstPerCell,
  burstPlan,
  EFFECTS_KEY,
  GLOW_KEY,
  HALO_TINT,
  lightenHex,
  MAX_BURST_PER_BEAT,
  MAX_BURST_PER_CELL,
  MAX_LIVE_PARTICLES,
  particleSize,
  particleTint,
} from '../../../game/dropchain/fx/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { setUpCascade, shareGame, sharedTest as test } from './dropchainHelpers'

const particles = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().particles ?? -1)

const withSettings = async (
  page: Page,
  { effects, glow }: { effects: boolean; glow: boolean },
) => {
  await page.addInitScript(
    ([effectsKey, glowKey, reduced, glowOn]) => {
      window.localStorage.setItem(effectsKey, reduced)
      window.localStorage.setItem(glowKey, glowOn)
    },
    [EFFECTS_KEY, GLOW_KEY, String(!effects), String(glow)],
  )
}

const dropCascade = async (page: Page) => {
  await setUpCascade(page)
  await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
}

test.describe('particles in the game', () => {
  shareGame(page => withSettings(page, { effects: true, glow: true }))

  test('a scored cascade bursts particles', async ({ page }) => {
    await dropCascade(page)
    expect(await particles(page)).toBeGreaterThan(0)
  })
})
