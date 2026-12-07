import { expect, test } from '@playwright/test'

test.describe('DropChain (Phaser)', () => {
  test('loads and renders a canvas', async ({ page }) => {
    await page.goto('/dropchain')
    await expect(page).toHaveTitle('DropChain')
    await expect(page.locator('canvas')).toBeVisible()
  })
})
