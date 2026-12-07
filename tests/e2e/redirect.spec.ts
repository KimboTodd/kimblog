import { expect, test } from '@playwright/test'

test('/dropchain-react answers with a permanent redirect to /dropchain', async ({
  request,
}) => {
  const response = await request.get('/dropchain-react', { maxRedirects: 0 })

  expect(response.status()).toBe(308)
  expect(response.headers()['location']).toMatch(/\/dropchain$/)
})

test('following /dropchain-react lands on /dropchain', async ({ page }) => {
  await page.goto('/dropchain-react')

  await expect(page).toHaveURL(/\/dropchain$/)
})
