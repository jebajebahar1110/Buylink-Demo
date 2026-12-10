import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'

const reportRoot = process.env.BUYLINK_BROWSER_REPORT_DIR
  || resolve(tmpdir(), 'BuyLink-browser-audit')

export default defineConfig({
  testDir: './browser-tests',
  testMatch: '**/*.spec.mjs',
  timeout: 30000,
  expect: {
    timeout: 7000,
  },
  fullyParallel: false,
  workers: 2,
  retries: 0,
  reporter: [
    ['list'],
    ['html', {
      outputFolder: resolve(reportRoot, 'html'),
      open: 'never',
    }],
    ['json', {
      outputFile: resolve(reportRoot, 'results.json'),
    }],
  ],
  outputDir: resolve(reportRoot, 'artifacts'),
  use: {
    baseURL: 'http://localhost:4178',
    browserName: 'chromium',
    headless: true,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev -- --host localhost --port 4178 --strictPort',
    url: 'http://localhost:4178',
    reuseExistingServer: false,
    timeout: 60000,
  },
  projects: [
    {
      name: 'Desktop',
      use: {
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'Tablet',
      use: {
        viewport: { width: 768, height: 1024 },
      },
    },
    {
      name: 'Mobile',
      use: {
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
})
