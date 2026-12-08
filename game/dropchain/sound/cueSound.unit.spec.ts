import { expect, test } from '@playwright/test'
import { MOVE_TICK_GAIN, MOVE_TICK_RATE, shouldTickMove } from './cueSound'

test.describe('move tick (pure)', () => {
  test('ticks only for a real column change', () => {
    expect(shouldTickMove(3, 4)).toBe(true)
    expect(shouldTickMove(3, 2)).toBe(true)
    expect(shouldTickMove(3, 3)).toBe(false)
  })

  test('is the step sound higher and quieter', () => {
    expect(MOVE_TICK_RATE).toBeGreaterThan(1)
    expect(MOVE_TICK_GAIN).toBeLessThan(1)
  })
})
