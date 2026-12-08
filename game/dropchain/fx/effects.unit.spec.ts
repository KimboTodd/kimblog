import { expect, test } from '@playwright/test'
import type { ShakeKind } from '../../../lib/dropchain/types'
import {
  burstPerCell,
  burstPlan,
  comboLabelFor,
  EFFECTS_KEY,
  GLOW_KEY,
  glowEnabled,
  glowFor,
  HALO_TINT,
  isLowEndDevice,
  lightenHex,
  MAX_BURST_PER_BEAT,
  MAX_BURST_PER_CELL,
  MAX_GLOW_STRENGTH,
  MAX_LIVE_PARTICLES,
  MAX_SHAKE_INTENSITY,
  MAX_SHAKE_MS,
  MAX_SHAKE_PX,
  parseStoredEffects,
  particleSize,
  particleTint,
  resolveGlowSetting,
  resolveReducedEffects,
  shakeFor,
  shakeVector,
} from './effects'

test.describe('reduced effects settings (pure)', () => {
  test('a stored choice wins over the system preference', () => {
    expect(resolveReducedEffects(false, true)).toBe(false)
    expect(resolveReducedEffects(true, false)).toBe(true)
  })

  test('without a stored choice it follows the system preference', () => {
    expect(resolveReducedEffects(null, true)).toBe(true)
    expect(resolveReducedEffects(null, false)).toBe(false)
  })

  test('only "true" and "false" are stored choices', () => {
    expect(parseStoredEffects('true')).toBe(true)
    expect(parseStoredEffects('false')).toBe(false)
    for (const raw of [null, '', 'yes', '1', '{"reduced":true}', 'TRUE']) {
      expect(parseStoredEffects(raw), `raw: ${raw}`).toBeNull()
    }
  })
})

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

test.describe('shakeFor (pure)', () => {
  const kinds: ShakeKind[] = ['rowPush', 'chain', 'gameOver', 'blast', 'strike']

  test('every shake is short and capped', () => {
    for (const kind of kinds) {
      const { duration, intensity } = shakeFor(kind)
      expect(duration, kind).toBeGreaterThan(0)
      expect(duration, kind).toBeLessThanOrEqual(MAX_SHAKE_MS)
      expect(intensity, kind).toBeGreaterThan(0)
      expect(intensity, kind).toBeLessThanOrEqual(MAX_SHAKE_INTENSITY)
    }
  })

  test('game over shakes hardest, a chain gently', () => {
    expect(shakeFor('gameOver').intensity).toBeGreaterThan(
      shakeFor('chain').intensity,
    )
  })
})

test.describe('shakeVector (pure)', () => {
  const kinds: ShakeKind[] = ['rowPush', 'chain', 'gameOver', 'blast', 'strike']
  const sizes = [
    { width: 720, height: 1180 },
    { width: 1180, height: 882 },
  ]

  test('no shake moves the board more than 6 px on either axis', () => {
    for (const kind of kinds) {
      for (const { width, height } of sizes) {
        const { x, y } = shakeVector(kind, width, height)
        expect(x * width, `${kind} x`).toBeLessThanOrEqual(MAX_SHAKE_PX)
        expect(y * height, `${kind} y`).toBeLessThanOrEqual(MAX_SHAKE_PX)
        expect(x).toBeGreaterThan(0)
        expect(y).toBeGreaterThan(0)
      }
    }
  })
})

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

test.describe('comboLabelFor', () => {
  test('names the combo and grows from 30 px at beat 2 to 42 px at beat 10', () => {
    expect(comboLabelFor(2)).toMatchObject({ text: 'COMBO ×2', size: 30 })
    expect(comboLabelFor(10).size).toBe(42)
    expect(comboLabelFor(30).size).toBe(42)
  })

  test('each early beat gets its own colour, then holds the hottest', () => {
    const colors = [2, 3, 4, 5].map(n => comboLabelFor(n).color)
    expect(new Set(colors).size).toBe(4)
    expect(comboLabelFor(9).color).toBe(comboLabelFor(5).color)
  })
})
