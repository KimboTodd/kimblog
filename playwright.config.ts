import { defineConfig, devices } from '@playwright/test'

// `--project=unit` runs pure specs only: no server, so skip the web server.
const unitOnly = process.argv.includes('--project=unit')

export default defineConfig({
  // A test that needs more than 15 s is a bad test: make it cheaper instead.
  timeout: 15_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // Local: one dot per test; failures still print in full. CI also writes
  // the HTML report that the workflow uploads on failure.
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'dot',
  use: {
    baseURL: 'http://localhost:3000',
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
        command: 'bun run start',
        url: 'http://localhost:3000',
        reuseExistingServer: false,
      },
})
