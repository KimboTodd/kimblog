/**
 * Audio settings: the pure parsing and detune rules (no page), then the M key
 * and a saved mute in the real game. The settings SOUND row is in
 * settings.spec.ts.
 */
import { expect, type Page, test } from '@playwright/test'
import {
  AUDIO_KEY,
  DEFAULT_AUDIO,
  MAX_DETUNE_CENTS,
  parseAudioSettings,
  sfxDetune,
} from '../../game/dropchain/audioSettings'
import {
  MOVE_TICK_GAIN,
  MOVE_TICK_RATE,
  shouldTickMove,
} from '../../game/dropchain/sound/cueSound'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../game/dropchain/testApi'
import { openGame } from './dropchainHelpers'

test.describe('audio settings', () => {
  test('parseAudioSettings keeps valid stored settings', () => {
    const saved = { master: 0.5, sfx: 0.25, music: 0, muted: true }
    expect(parseAudioSettings(JSON.stringify(saved))).toEqual(saved)
  })

  test('parseAudioSettings falls back to defaults for missing or unreadable input', () => {
    for (const raw of [null, '', '{oops', 'null', '42', '"muted"', '[]']) {
      expect(parseAudioSettings(raw), `raw: ${raw}`).toEqual(DEFAULT_AUDIO)
    }
  })

  test('parseAudioSettings fixes each bad field on its own and clamps levels', () => {
    const raw = JSON.stringify({
      master: 7,
      sfx: -1,
      music: 'loud',
      muted: 'yes',
    })
    expect(parseAudioSettings(raw)).toEqual({
      master: 1,
      sfx: 0,
      music: DEFAULT_AUDIO.music,
      muted: DEFAULT_AUDIO.muted,
    })
    expect(parseAudioSettings('{"muted":true}')).toEqual({
      ...DEFAULT_AUDIO,
      muted: true,
    })
  })

  test('sfxDetune stays within the limit and spans both directions', () => {
    expect(sfxDetune(() => 0)).toBe(-MAX_DETUNE_CENTS)
    expect(sfxDetune(() => 1)).toBe(MAX_DETUNE_CENTS)
    expect(sfxDetune(() => 0.5)).toBe(0)
    // ±50 cents is about ±2.9% in pitch.
    expect(2 ** (MAX_DETUNE_CENTS / 1200) - 1).toBeLessThan(0.03)
  })
})

const audio = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.audio() ?? null)

const stored = (page: Page) =>
  page.evaluate(k => window.localStorage.getItem(k), AUDIO_KEY)

/**
 * Phaser mutes by scheduling a gain change on the audio clock, which only
 * runs (and shows in `applied`) once the context is resumed by a key or tap.
 */
const resume = (page: Page) => page.keyboard.press('ArrowLeft')

const waitForMuted = (page: Page, muted: boolean) =>
  page.waitForFunction(m => window.__DROPCHAIN__?.audio().applied === m, muted)

// Own page per test: localStorage carries between tests in a shared page (the saved mute would leak).
test.describe('mute', () => {
  test('the M key toggles mute and a saved mute is applied after a reload', async ({
    page,
  }) => {
    await openGame(page)
    await page.keyboard.press('m')
    await waitForMuted(page, true)
    expect(JSON.parse((await stored(page)) ?? 'null')).toMatchObject({
      muted: true,
    })

    await openGame(page)
    expect(await audio(page)).toMatchObject({ muted: true })
    await resume(page)
    await waitForMuted(page, true)

    await page.keyboard.press('m')
    await waitForMuted(page, false)
  })

  // The parsing rules are the pure tests above; this proves the game loads.
  test('loads with unusable stored settings', async ({ page }) => {
    await page.addInitScript(
      ([key, value]) => window.localStorage.setItem(key, value),
      [AUDIO_KEY, '{oops'],
    )
    await openGame(page)
    expect(await audio(page)).toMatchObject({
      master: DEFAULT_AUDIO.master,
      muted: false,
    })
    await expect(page.locator('[data-scene="play"]')).toBeVisible()
  })
})
