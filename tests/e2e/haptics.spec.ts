/**
 * Haptics: the pure rules (which cue buzzes, how long, once per cascade),
 * then the live game, counted through `effects().vibrations` because
 * headless browsers have no vibration motor.
 */
import { expect, type Page, test } from '@playwright/test'
import { CHAIN_SHAKE_AT, EFFECTS_KEY } from '../../game/dropchain/effects'
import {
  HAPTIC_CHAIN_MS,
  HAPTIC_LEVEL_UP_MS,
  hapticFor,
  vibrate,
} from '../../game/dropchain/haptics'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { LINKS_PER_LEVEL } from '../../lib/dropchain/engine'
import { openGame, playDrops, setUpCascade } from './dropchainHelpers'

test.describe('haptic rules (pure)', () => {
  test('patterns are short ticks, the level-up a little longer', () => {
    expect(HAPTIC_CHAIN_MS).toBeLessThanOrEqual(15)
    expect(HAPTIC_LEVEL_UP_MS).toBeGreaterThan(HAPTIC_CHAIN_MS)
    expect(HAPTIC_LEVEL_UP_MS).toBeLessThanOrEqual(30)
  })

  test('small beats are silent', () => {
    for (let n = 1; n < CHAIN_SHAKE_AT; n++) {
      expect(hapticFor({ type: 'beat', n }, false)).toEqual({
        ms: 0,
        buzzed: false,
      })
    }
  })

  test('the first beat to reach the big chain buzzes', () => {
    expect(hapticFor({ type: 'beat', n: CHAIN_SHAKE_AT }, false)).toEqual({
      ms: HAPTIC_CHAIN_MS,
      buzzed: true,
    })
  })

  test('later beats of the same cascade stay silent', () => {
    for (const n of [CHAIN_SHAKE_AT + 1, 6, 10]) {
      expect(hapticFor({ type: 'beat', n }, true)).toEqual({
        ms: 0,
        buzzed: true,
      })
    }
  })

  test('a new cascade (beat 1) buzzes again at its big beat', () => {
    const reset = hapticFor({ type: 'beat', n: 1 }, true)
    expect(reset.buzzed).toBe(false)
    expect(
      hapticFor({ type: 'beat', n: CHAIN_SHAKE_AT }, reset.buzzed).ms,
    ).toBe(HAPTIC_CHAIN_MS)
  })

  test('a level-up buzzes and leaves the cascade state alone', () => {
    expect(hapticFor({ type: 'levelUp' }, true)).toEqual({
      ms: HAPTIC_LEVEL_UP_MS,
      buzzed: true,
    })
    expect(hapticFor({ type: 'levelUp' }, false).buzzed).toBe(false)
  })

  test('every other cue is silent', () => {
    for (const cue of [
      { type: 'rowPush' },
      { type: 'gameOver' },
      { type: 'pushWarn' },
      { type: 'fall', groups: 1 },
    ] as const) {
      expect(hapticFor(cue, false).ms).toBe(0)
    }
  })

  test('vibrate never throws and reports false without a device', () => {
    expect(vibrate(0)).toBe(false)
    expect(vibrate(HAPTIC_CHAIN_MS)).toBe(false)
  })
})

const effects = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.effects())

const withEffects = async (page: Page, on: boolean) => {
  await page.addInitScript(
    ([key, value]) => window.localStorage.setItem(key, value),
    [EFFECTS_KEY, String(!on)],
  )
}

const dropCascade = async (page: Page) => {
  await setUpCascade(page)
  await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
  await page.waitForFunction(() => window.__DROPCHAIN__?.idle)
}

test.describe('haptics in the game', () => {
  test('a big cascade buzzes once, not on every beat', async ({ page }) => {
    await withEffects(page, true)
    await dropCascade(page)
    const info = await effects(page)
    expect(info?.shakes).toBeGreaterThan(0)
    // The cascade is the seventh link, so it also levels up: one buzz for
    // the big chain, one for the level.
    const level = (await page.evaluate(() => window.__DROPCHAIN__?.state()))
      ?.level
    expect(level).toBe(2)
    expect(info?.vibrations).toBe(2)
  })

  test('reduced effects: no buzz', async ({ page }) => {
    await withEffects(page, false)
    await dropCascade(page)
    expect((await effects(page))?.vibrations).toBe(0)
  })

  test('a level-up buzzes once', async ({ page }) => {
    await withEffects(page, true)
    await openGame(page)
    await playDrops(page, [0, 1, 2, 3, 4, 5, 6].slice(0, LINKS_PER_LEVEL - 1))
    expect((await effects(page))?.vibrations).toBe(1)
  })
})
