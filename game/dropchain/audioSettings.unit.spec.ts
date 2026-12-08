import { expect, test } from '@playwright/test'
import {
  AUDIO_KEY,
  DEFAULT_AUDIO,
  MAX_DETUNE_CENTS,
  parseAudioSettings,
  sfxDetune,
} from './audioSettings'
import {
  MOVE_TICK_GAIN,
  MOVE_TICK_RATE,
  shouldTickMove,
} from './sound/cueSound'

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
