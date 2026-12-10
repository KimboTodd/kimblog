import { expect, test } from '@playwright/test'
import { LINKS_PER_LEVEL } from '../../../lib/dropchain/engine'
import { CHAIN_SHAKE_AT, EFFECTS_KEY } from './effects'
import {
  HAPTIC_CHAIN_MS,
  HAPTIC_LEVEL_UP_MS,
  HAPTIC_POWER_MS,
  hapticFor,
  vibrate,
} from './haptics'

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

  test('a blast or a strike buzzes the same as a level-up', () => {
    const blast = hapticFor({ type: 'blast', cells: [] }, false)
    const strike = hapticFor({ type: 'strike', x: 2, cells: [] }, false)
    expect(blast).toEqual({ ms: HAPTIC_POWER_MS, buzzed: false })
    expect(strike).toEqual({ ms: HAPTIC_POWER_MS, buzzed: false })
    expect(HAPTIC_POWER_MS).toBe(HAPTIC_LEVEL_UP_MS)
  })

  test('every other cue is silent', () => {
    for (const cue of [
      { type: 'powerRoll', power: 'bomb', spin: true },
      { type: 'scramble' },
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
