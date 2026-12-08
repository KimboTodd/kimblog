/**
 * Scored-link glow: the pure decision (reduced effects, the setting, the
 * low-end default) and the live game, which glows each scored beat. The two
 * ways to switch it off are the pure `glowEnabled` tests. Tests count
 * `effects().glows` instead of looking at pixels.
 */
import { expect, type Page, test } from '@playwright/test'
import {
  EFFECTS_KEY,
  GLOW_KEY,
  glowEnabled,
  glowFor,
  HALO_TINT,
  isLowEndDevice,
  lightenHex,
  MAX_GLOW_STRENGTH,
  resolveGlowSetting,
} from '../../game/dropchain/effects'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { setUpCascade } from './dropchainHelpers'

test.describe('glow decision (pure)', () => {
  test('shows when the setting is on and effects are not reduced', () => {
    expect(glowEnabled(false, true)).toBe(true)
  })

  test('reduced effects skip the glow even when the setting is on', () => {
    expect(glowEnabled(true, true)).toBe(false)
  })

  test('the setting off skips the glow', () => {
    expect(glowEnabled(false, false)).toBe(false)
  })

  test('defaults on; a saved choice wins', () => {
    expect(resolveGlowSetting(null, false)).toBe(true)
    expect(resolveGlowSetting(false, false)).toBe(false)
    expect(resolveGlowSetting(true, true)).toBe(true)
  })

  test('defaults off on a low-end device', () => {
    expect(resolveGlowSetting(null, true)).toBe(false)
    expect(isLowEndDevice(2, undefined)).toBe(true)
    expect(isLowEndDevice(8, 2)).toBe(true)
    expect(isLowEndDevice(8, 8)).toBe(false)
    expect(isLowEndDevice(undefined, undefined)).toBe(false)
  })
})

test.describe('glowFor (pure)', () => {
  test('a 1-chain is quieter than a 4-chain, and both stay capped', () => {
    const one = glowFor(1)
    const four = glowFor(4)
    expect(one.strength).toBeLessThan(four.strength)
    expect(one.alpha).toBeLessThan(four.alpha)
    expect(glowFor(40).strength).toBeLessThanOrEqual(MAX_GLOW_STRENGTH)
    expect(glowFor(40).alpha).toBeLessThanOrEqual(1)
  })
})

test.describe('lightenHex (pure)', () => {
  test('0 keeps the colour and 1 is white', () => {
    expect(lightenHex(0x2563eb, 0)).toBe(0x2563eb)
    expect(lightenHex(0x2563eb, 1)).toBe(0xffffff)
  })

  test('mixes each channel toward white', () => {
    expect(lightenHex(0x000000, 0.5)).toBe(0x808080)
    expect(lightenHex(0xff0000, 0.5)).toBe(0xff8080)
  })

  test('the halo tint is lighter than the link but not white', () => {
    const tint = lightenHex(0x2563eb, HALO_TINT)
    expect(tint).not.toBe(0x2563eb)
    expect(tint).not.toBe(0xffffff)
  })
})

const glows = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects().glows ?? -1)

/** Starts every page with the given effects and glow choices saved. */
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

test.describe('glow in the game', () => {
  test('a scored cascade glows once per beat', async ({ page }) => {
    await withSettings(page, { effects: true, glow: true })
    await setUpCascade(page)
    const before = await glows(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
    const beats = await page.evaluate(() => window.__DROPCHAIN__?.beats())
    expect(beats?.length).toBeGreaterThan(1)
    expect((await glows(page)) - before).toBeGreaterThanOrEqual(
      beats?.length ?? 0,
    )
  })
})
