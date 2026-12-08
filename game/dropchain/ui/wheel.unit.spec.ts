import { expect, test } from '@playwright/test'
import { inSectorGap, sectorAt, spinTarget, WHEEL, wedgeUnder } from './wheel'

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
    expect(inSectorGap(0, 50, 5, 6)).toBe(true)
    expect(inSectorGap(36, 50, 5, 6)).toBe(false)
    // 2 degrees from a boundary: inside the gap at 50 units out, not at 150.
    expect(inSectorGap(2, 50, 5, 6)).toBe(true)
    expect(inSectorGap(2, 150, 5, 6)).toBe(false)
  })
})
