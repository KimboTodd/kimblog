/**
 * Unavailable storage (private mode, blocked cookies): the one browser test
 * for it. The tutorial, the daily result and the personal bests each guard
 * their own storage access, and one run through all three covers them. The
 * stores' normal reads and writes are in tutorial, dailyGame and bestsGame.
 */
import { expect, test } from '@playwright/test'
import { TUTORIAL_PANEL } from '../../../game/dropchain/view/layout'
import { toPage } from './dropchainHelpers'

// Own page per test: localStorage carries between tests in a shared page (blocked or saved storage would leak).
test('without storage the tutorial, a daily and the bests still work', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError')
      },
    })
  })
  const errors: Error[] = []
  page.on('pageerror', e => errors.push(e))

  // The tutorial cannot see that it was done, so a fresh Start runs it.
  await page.goto('/dropchain?e2e=1&tutorial=1')
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForFunction(() => window.__DROPCHAIN__?.ready === true)
  await page.keyboard.press('s')
  await page.waitForFunction(() => window.__DROPCHAIN__?.tutorial() !== null)
  const skip = await toPage(page, TUTORIAL_PANEL.skip.x, TUTORIAL_PANEL.skip.y)
  await page.mouse.click(skip.x, skip.y)
  await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'playing')

  // Play the daily out: its result and the bests have nowhere to be saved.
  await page.evaluate(async () => {
    const api = window.__DROPCHAIN__
    if (!api) throw new Error('no test API')
    api.setTimingScale(0.02)
    const idle = () =>
      new Promise<void>(resolve => {
        const check = () =>
          api.idle ? resolve() : requestAnimationFrame(check)
        check()
      })
    for (let i = 0; i < 300 && api.phase === 'playing'; i++) {
      api.act('drop')
      await idle()
    }
  })
  await page.waitForFunction(() => window.__DROPCHAIN__?.phase === 'over')
  expect(
    await page.evaluate(() => window.__DROPCHAIN__?.bests()),
  ).not.toBeNull()
  expect(
    await page.evaluate(() => window.__DROPCHAIN__?.daily().stored),
  ).toBeNull()
  expect(errors).toEqual([])
})
