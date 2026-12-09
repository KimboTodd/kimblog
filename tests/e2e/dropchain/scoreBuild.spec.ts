/**
 * Score build-up: the HUD score counts up to the engine's score (the step
 * sums are in score.unit.spec.ts) (pause holding it is in
 * pause.spec.ts).
 * Tests read `score()` from the test API instead of looking at pixels.
 */
import { expect, type Page } from '@playwright/test'
// Type-only: brings in the `window.__DROPCHAIN__` declaration.
import type {} from '../../../game/dropchain/testApi'
import { setUpCascade, shareGame, sharedTest as test } from './dropchainHelpers'

const score = (page: Page) => page.evaluate(() => window.__DROPCHAIN__?.score())

const engineScore = (page: Page) =>
  page.evaluate(() => window.__DROPCHAIN__?.state()?.score)

test.describe('score build-up (live)', () => {
  shareGame()

  test('the displayed score lands on the engine score', async ({ page }) => {
    await setUpCascade(page)
    const before = (await engineScore(page)) ?? 0
    await page.evaluate(() => window.__DROPCHAIN__?.setTimingScale(0.2))
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(() => window.__DROPCHAIN__?.score().counting)
    await page.waitForFunction(
      () =>
        window.__DROPCHAIN__?.idle && !window.__DROPCHAIN__.score().counting,
    )
    const info = await score(page)
    expect(info?.counting).toBe(false)
    expect(info?.displayed).toBe(await engineScore(page))
    expect(info?.displayed).toBeGreaterThan(before)
  })

  test('the score display never holds the board: idle while shares fly', async ({
    page,
  }) => {
    await setUpCascade(page)
    await page.evaluate(() => window.__DROPCHAIN__?.act('drop'))
    await page.waitForFunction(
      () => window.__DROPCHAIN__?.idle && window.__DROPCHAIN__.score().counting,
    )
    const info = await score(page)
    expect(info?.displayed).toBeLessThan((await engineScore(page)) ?? 0)
    await page.waitForFunction(() => !window.__DROPCHAIN__?.score().counting)
    expect((await score(page))?.displayed).toBe(await engineScore(page))
  })
})
