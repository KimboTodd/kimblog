import { defineConfig, devices } from '@playwright/test'

// `--project=unit` runs pure specs only: no server, so skip the web server.
const unitOnly = process.argv.includes('--project=unit')

// Parallel runs: each picks its own PORT (and NEXT_DIST_DIR for the build).
const port = process.env.PORT ?? '3000'
const baseURL = `http://localhost:${port}`

export default defineConfig({
  outputDir: port === '3000' ? 'test-results' : `test-results-${port}`,
  // A test that needs more than 15 s is a bad test: make it cheaper instead.
  timeout: 15_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Local: one dot per test; failures still print in full. CI also writes
  // the HTML report that the workflow uploads on failure.
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'dot',
  use: {
    baseURL,
    trace: process.env.CI ? 'on-first-retry' : 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      // Pure specs next to their modules. No server, no browser.
      name: 'unit',
      testDir: '.',
      testMatch: /\.unit\.spec\.ts$/,
      testIgnore: /node_modules|\.next/,
    },
    {
      name: 'blog',
      testIgnore: /dropchain\//,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'dropchain',
      testDir: './tests/e2e/dropchain',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: /\.mobile\.spec\.ts$/,
    },
    {
      // Touch-only DropChain specs; everything else runs once, on desktop.
      name: 'dropchain-mobile',
      testDir: './tests/e2e/dropchain',
      use: { ...devices['Pixel 7'], hasTouch: true },
      testMatch: /\.mobile\.spec\.ts$/,
    },
  ],
  webServer: unitOnly
    ? undefined
    : {
        command: `bun run start -- -p ${port}`,
        url: baseURL,
        reuseExistingServer: false,
      },
})
