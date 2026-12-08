/**
 * Scored-cell particles: the pure counts, caps and tints, then the live
 * game, which bursts on each scored beat and stays silent when effects are
 * reduced. Tests count `effects().particles`, not pixels.
 */
import { expect, type Page, test } from '@playwright/test'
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
} from '../../game/dropchain/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { setUpCascade } from './dropchainHelpers'

test.describe('burst size (pure)', () => {
  test('chains of 3 or more burst bigger, rising to the cap at beat 10', () => {
    expect(burstPerCell(3)).toBeGreaterThan(burstPerCell(2))
    expect(burstPerCell(6)).toBeGreaterThan(burstPerCell(3))
    expect(burstPerCell(10)).toBe(MAX_BURST_PER_CELL)
    expect(burstPerCell(40)).toBe(MAX_BURST_PER_CELL)
  })

  test('particles are a little larger from beat 3', () => {
    expect(particleSize(3)).toBeGreaterThan(particleSize(2))
    expect(particleSize(10)).toBeGreaterThan(particleSize(3))
  })
})

test.describe('burst caps (pure)', () => {
  test('a beat never exceeds the per-beat cap', () => {
    for (const cells of [3, 4, 8, 20]) {
      expect(burstPlan(10, cells, 0) * cells).toBeLessThanOrEqual(
        MAX_BURST_PER_BEAT,
      )
    }
  })

  test('live particles never pass the screen cap', () => {
    const live = MAX_LIVE_PARTICLES - 10
    expect(burstPlan(10, 4, live) * 4).toBeLessThanOrEqual(10)
    expect(burstPlan(10, 4, MAX_LIVE_PARTICLES)).toBe(0)
  })

  test('an empty beat emits nothing', () => {
    expect(burstPlan(5, 0, 0)).toBe(0)
  })
})

test.describe('particle tint (pure)', () => {
  const link = 0x3cbcfc

  test('alternates the link colour and its lighter tint', () => {
    expect(particleTint(link, 0, 4, 1)).toBe(link)
    expect(particleTint(link, 1, 4, 1)).toBe(lightenHex(link, HALO_TINT))
  })

  test('pure white only on the last particle of a chain of 3 or more', () => {
    expect(particleTint(link, 3, 4, 3)).toBe(0xffffff)
    expect(particleTint(link, 3, 4, 2)).not.toBe(0xffffff)
    expect(particleTint(link, 2, 4, 3)).not.toBe(0xffffff)
  })
})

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
  test('a scored cascade bursts particles', async ({ page }) => {
    await withSettings(page, { effects: true, glow: true })
    await dropCascade(page)
    expect(await particles(page)).toBeGreaterThan(0)
  })

  test('reduced effects emit none', async ({ page }) => {
    await withSettings(page, { effects: false, glow: true })
    await dropCascade(page)
    expect(await particles(page)).toBe(0)
  })

  test('the glow setting off (the low-end default) emits none', async ({
    page,
  }) => {
    await withSettings(page, { effects: true, glow: false })
    await dropCascade(page)
    expect(await particles(page)).toBe(0)
  })
})
