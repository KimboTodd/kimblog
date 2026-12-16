import { expect, test } from '@playwright/test'
import { getState, openGame, playDrops, QUIET_SEED } from './dropchainHelpers'

test.describe('pause smoke test', () => {
  test('blur pauses the game and a key resumes without acting', async ({
    page,
  }) => {
    await openGame(page, QUIET_SEED)
    await playDrops(page, [])
    const before = await getState(page)

    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    expect(await page.evaluate(() => window.__DROPCHAIN__?.paused)).toBe(true)

    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(() => window.__DROPCHAIN__?.paused === false)
    expect((await getState(page))?.active?.x).toBe(before?.active?.x)

    await page.keyboard.press('ArrowLeft')
    await page.waitForFunction(
      x => window.__DROPCHAIN__?.state()?.active?.x !== x,
      before?.active?.x,
    )
  })
})
