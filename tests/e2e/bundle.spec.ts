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
    const scripts: Promise<{ url: string; size: number; phaser: boolean }>[] =
      []
    page.on('response', response => {
      if (response.request().resourceType() !== 'script') return
      scripts.push(
        (async () => {
          const [sizes, body] = await Promise.all([
            response.request().sizes(),
            response.text(),
          ])
          return {
            url: response.url(),
            size: sizes.responseBodySize,
            phaser: body.includes('phaser.io'),
          }
        })(),
      )
    })
    await page.goto(path)
    await page.waitForLoadState('networkidle')

    const loaded = await Promise.all(scripts)
    const total = loaded.reduce((sum, s) => sum + s.size, 0)
    test.info().annotations.push({
      type: 'js-bytes',
      description: `${loaded.length} scripts, ${total} bytes`,
    })
    expect(loaded.filter(s => s.phaser).map(s => s.url)).toEqual([])
    expect(total).toBeLessThan(BUDGET_BYTES)
  })
}
