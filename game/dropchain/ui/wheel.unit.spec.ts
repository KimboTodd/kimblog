import { expect, test } from '@playwright/test'
import { sectorAt, sectorSpan, spinTarget, WHEEL, wedgeUnder } from './wheel'

test.describe('the prize wheel', () => {
  test('stops with the chosen power under the pointer, whatever the spin', () => {
    for (const power of WHEEL) {
      for (const turns of [3, 4, 5]) {
        for (const offset of [-40, 0, 40]) {
          expect(wedgeUnder(spinTarget(power, turns, offset))).toBe(power)
        }
      }
    }
  })

  test('before it turns the pointer is on the first wedge', () => {
    expect(wedgeUnder(0)).toBe(WHEEL[0])
  })
})

test.describe('sectors', () => {
  test('sectorAt splits the circle into equal sectors from the top', () => {
    expect(sectorAt(0, 7)).toBe(0)
    expect(sectorAt(51.5, 7)).toBe(1)
    expect(sectorAt(359, 7)).toBe(6)
    expect(sectorAt(-1, 5)).toBe(4)
  })

  test('the gap is a fixed width, so it is wider in angle nearer the centre', () => {
    const [near0, near1] = sectorSpan(0, 5, 50, 6)
    const [far0, far1] = sectorSpan(0, 5, 150, 6)
    expect(near0).toBeGreaterThan(far0)
    expect(near1).toBeLessThan(far1)
    // Neighbouring sectors are 6 units apart at the radius, whatever it is.
    const [next0] = sectorSpan(1, 5, 50, 6)
    expect(((next0 - near1) * Math.PI * 50) / 180).toBeCloseTo(6)
  })
})
