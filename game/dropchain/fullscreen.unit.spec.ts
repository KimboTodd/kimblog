import { expect, test } from '@playwright/test'
import { shouldRequestFullscreen } from './fullscreen'

test.describe('shouldRequestFullscreen', () => {
  test('asks on the first start', () => {
    expect(shouldRequestFullscreen(false, true)).toBe(true)
  })

  test('does not ask again once asked', () => {
    expect(shouldRequestFullscreen(true, true)).toBe(false)
  })

  test('does not ask for anything but a start', () => {
    expect(shouldRequestFullscreen(false, false)).toBe(false)
  })
})
