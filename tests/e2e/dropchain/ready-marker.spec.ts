import { expect, test } from '@playwright/test'

// The Play scene sets data-scene="play" on the game container once it is
// interactive. Waiting on it replaces fixed sleeps.
const PLAY_MARKER = '[data-scene="play"]'

test.describe('DropChain ready marker', () => {
  test('test API is off without ?e2e=1', async ({ page }) => {
    await page.goto('/dropchain')
    await page.locator(PLAY_MARKER).waitFor()
    expect(await page.evaluate(() => window.__DROPCHAIN__)).toBeUndefined()
  })

  test('test API is on with ?e2e=1', async ({ page }) => {
    await page.goto('/dropchain?e2e=1')
    await page.locator(PLAY_MARKER).waitFor()
    expect(await page.evaluate(() => window.__DROPCHAIN__)).toBeDefined()
  })
})
