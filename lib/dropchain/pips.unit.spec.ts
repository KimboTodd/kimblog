import { expect, test } from '@playwright/test'
import { isPushWarning, pipMeter } from './pips'

test.describe('pipMeter', () => {
  test('is empty before the first link', () => {
    expect(pipMeter(0)).toEqual({ filled: 0, total: 7, full: false })
  })

  test('link 1 fills one box', () => {
    expect(pipMeter(1)).toEqual({ filled: 1, total: 7, full: false })
  })

  test('link 7 fills all seven: full', () => {
    expect(pipMeter(7)).toEqual({ filled: 7, total: 7, full: true })
  })

  test('link 8 starts the next cycle at one box', () => {
    expect(pipMeter(8)).toEqual({ filled: 1, total: 7, full: false })
  })

  test('is full once per cycle, on every seventh link', () => {
    const fullAt = []
    for (let n = 0; n <= 30; n++) if (pipMeter(n).full) fullAt.push(n)
    expect(fullAt).toEqual([7, 14, 21, 28])
  })

  test('is empty once the push has happened', () => {
    expect(pipMeter(7, true)).toEqual({ filled: 0, total: 7, full: false })
    expect(pipMeter(5, true)).toEqual({ filled: 5, total: 7, full: false })
  })

  test('warns only on a full meter', () => {
    expect([pipMeter(6), pipMeter(7), pipMeter(8)].map(isPushWarning)).toEqual([
      false,
      true,
      false,
    ])
  })
})
