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
} from '../../../game/dropchain/sound/audioSettings'
import {
  MOVE_TICK_GAIN,
  MOVE_TICK_RATE,
  shouldTickMove,
} from '../../../game/dropchain/sound/cueSound'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { openGame } from './dropchainHelpers'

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
