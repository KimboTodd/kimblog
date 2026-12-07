/**
 * Fullscreen on the first start tap: the pure rule, and the live game
 * (one request per page load; the game starts without fullscreen support).
 */
import { expect, type Page, test } from '@playwright/test'
import { shouldRequestFullscreen } from '../../game/dropchain/fullscreen'
import { getPhase, openGame, settle, titleBoxPoint } from './dropchainHelpers'

const requested = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.fullscreen().requested)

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

test('a title tap requests fullscreen once and the game starts', async ({
  page,
}) => {
  await openGame(page, null)
  expect(await requested(page)).toBe(0)
  const { x, y } = await titleBoxPoint(page)
  await settle(page, () => page.mouse.click(x, y))
  expect(await requested(page)).toBe(1)
  expect(await getPhase(page)).toBe('playing')

  await settle(page, async () => {
    await page.evaluate(() => window.__DROPCHAIN__?.act('start'))
  })
  expect(await requested(page)).toBe(1)
})

test('the game starts when fullscreen is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', {
      value: undefined,
      configurable: true,
    })
  })
  await openGame(page, null)
  const { x, y } = await titleBoxPoint(page)
  await settle(page, () => page.mouse.click(x, y))
  expect(await getPhase(page)).toBe('playing')
  expect(await requested(page)).toBe(0)
})
