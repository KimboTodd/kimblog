import { gzipSync } from 'node:zlib'
import { expect, test } from '@playwright/test'

/**
 * Bundle guard: blog pages must not load Phaser (about 345 KiB gzip on its
 * own). The budget is for compressed JS bytes on the wire.
 */
const BUDGET_BYTES = 250 * 1024

for (const path of ['/', '/posts/dropchain']) {
  test(`${path} stays under the JS budget and never loads Phaser`, async ({
    page,
  }) => {
    await page.goto(path)
    // The scripts the page references, fetched again for size and content
    // (no wait for the network to go quiet).
    const urls = await page.evaluate(() =>
      Array.from(document.scripts, s => s.src).filter(Boolean),
    )
    const loaded = await Promise.all(
      urls.map(async url => {
        const response = await page.request.get(url)
        const body = await response.body()
        // Wire size: the server's compressed length when it states one,
        // else the body gzipped here.
        const stated = Number(response.headers()['content-length'])
        return {
          url,
          size: stated > 0 ? stated : gzipSync(body).length,
          phaser: body.includes('phaser.io'),
        }
      }),
    )
    const total = loaded.reduce((sum, s) => sum + s.size, 0)
    test.info().annotations.push({
      type: 'js-bytes',
      description: `${loaded.length} scripts, ${total} bytes`,
    })
    expect(loaded.filter(s => s.phaser).map(s => s.url)).toEqual([])
    expect(total).toBeLessThan(BUDGET_BYTES)
  })
}

test('/dropchain does not download the test API without ?e2e=1', async ({
  page,
}) => {
  const bodies: Promise<string>[] = []
  page.on('response', response => {
    if (response.url().endsWith('.js')) {
      bodies.push(response.text().catch(() => ''))
    }
  })
  await page.goto('/dropchain')
  await expect(page.locator('[data-scene="play"]')).toBeAttached()
  const scripts = await Promise.all(bodies)
  expect(scripts.some(body => body.includes('window.__DROPCHAIN__'))).toBe(
    false,
  )
  expect(await page.evaluate(() => '__DROPCHAIN__' in window)).toBe(false)
})
