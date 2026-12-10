import { defineConfig } from '@playwright/test'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'

const reportRoot =
  process.env.BUYLINK_ADVANCED_AUDIT_DIR ||
  resolve(tmpdir(), 'BuyLink-advanced-audit')

export default defineConfig({
  testDir: './browser-tests',
  testMatch: '**/*.audit.mjs',
  timeout: 60000,
  workers: 1,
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
    browserName: 'chromium',
    headless: true,
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'npm run dev -- --host localhost --port 4181 --strictPort',
      url: 'http://localhost:4181',
      reuseExistingServer: false,
      timeout: 60000,
    },
    {
      command: 'npm run preview -- --host localhost --port 4182 --strictPort',
      url: 'http://localhost:4182',
      reuseExistingServer: false,
      timeout: 60000,
    },
  ],
  projects: [
    {
      name: 'Desktop',
      use: {
        viewport: { width: 1440, height: 900 },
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
