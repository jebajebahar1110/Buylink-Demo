import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { writeFileSync } from 'node:fs'

const development = 'http://localhost:4181'
const production = 'http://localhost:4182'

const roles = [
  'administrator',
  'purchasing',
  'finance',
  'committee',
]

test.beforeEach(async ({ page }) => {
  // Keep the audit isolated from real backend services.
  await page.route('**/*', route => {
    const request = route.request()
    const url = new URL(request.url())

    const localOrigins = [
      development,
      production,
    ]

    if (
      !localOrigins.includes(url.origin) ||
      ['fetch', 'xhr'].includes(request.resourceType())
    ) {
      return route.abort()
    }

    return route.continue()
  })
})

async function openReady(page, url, selector) {
  const response = await page.goto(url)

  expect(response?.ok()).toBeTruthy()

  await expect(page.locator(selector)).toBeVisible()

  await page.evaluate(async () => {
    await document.fonts.ready
  })
}

const auditPages = [
  {
    name: 'login',
    url: `${development}/login`,
    selector: '#email',
  },
  ...roles.map(role => ({
    name: `${role}-dashboard`,
    url: `${development}/__preview/${role}/dashboard`,
    selector: '#workspace-main-content',
  })),
  {
    name: 'product-management',
    url: `${development}/__preview/administrator/products`,
    selector: '#workspace-main-content',
  },
  {
    name: 'user-management',
    url: `${development}/__preview/administrator/users`,
    selector: '#workspace-main-content',
  },
  {
    name: 'rfq-management',
    url: `${development}/__preview/purchasing/rfq`,
    selector: '#workspace-main-content',
  },
  {
    name: 'supplier-payments',
    url: `${development}/__preview/finance/payments`,
    selector: '#workspace-main-content',
  },
  {
    name: 'committee-analytics',
    url: `${development}/__preview/committee/purchasing-analytics`,
    selector: '#workspace-main-content',
  },
]

for (const target of auditPages) {
  test(`Accessibility audit: ${target.name}`, async ({
    page,
  }, testInfo) => {
    await openReady(page, target.url, target.selector)

    const result = await new AxeBuilder({ page })
      .withTags([
        'wcag2a',
        'wcag2aa',
        'wcag21a',
        'wcag21aa',
      ])
      .analyze()

    const summary = {
      page: target.name,
      viewport: testInfo.project.name,
      violations: result.violations.map(item => ({
        id: item.id,
        impact: item.impact,
        description: item.description,
        help: item.help,
        helpUrl: item.helpUrl,
        nodes: item.nodes.map(node => ({
          target: node.target,
          failureSummary: node.failureSummary,
        })),
      })),
      incompleteRules: result.incomplete.length,
      passedRules: result.passes.length,
    }

    const output = testInfo.outputPath('accessibility.json')

    writeFileSync(output, JSON.stringify(summary, null, 2))

    await testInfo.attach('Accessibility findings', {
      path: output,
      contentType: 'application/json',
    })

    console.log(
      `AXE ${target.name}: ${result.violations.length} violation rules`
    )

    expect(
      result.violations.map(item => ({
        id: item.id,
        impact: item.impact,
      }))
    ).toEqual([])
  })

  test(`Performance measurement: ${target.name}`, async ({
    page,
  }, testInfo) => {
    const start = Date.now()

    await openReady(page, target.url, target.selector)

    const readyMs = Date.now() - start

    const navigation = await page.evaluate(() => {
      const entry = performance.getEntriesByType(
        'navigation'
      )[0]

      return entry ? {
        domInteractiveMs: entry.domInteractive,
        domContentLoadedMs: entry.domContentLoadedEventEnd,
        loadEventEndMs: entry.loadEventEnd,
        transferSize: entry.transferSize,
        domElements: document.querySelectorAll('*').length,
      } : null
    })

    const measurement = {
      page: target.name,
      viewport: testInfo.project.name,
      readyMs,
      navigation,
    }

    const output = testInfo.outputPath('performance.json')

    writeFileSync(
      output,
      JSON.stringify(measurement, null, 2)
    )

    await testInfo.attach('Performance measurements', {
      path: output,
      contentType: 'application/json',
    })

    console.log(
      `PERFORMANCE ${target.name}: ${readyMs} ms`
    )

    expect(navigation).not.toBeNull()
  })
}

for (const role of roles) {
  test(`Production preview denied: ${role}`, async ({
    page,
  }) => {
    await page.goto(
      `${production}/__preview/${role}/dashboard`
    )

    await expect(page).toHaveURL(/\/login$/)

    await expect(page.locator('#email')).toBeVisible()

    await expect(
      page.locator('#workspace-main-content')
    ).toHaveCount(0)

    await expect(
      page.getByText('Local UI Preview', { exact: true })
    ).toHaveCount(0)
  })
}

for (const route of [
  '/dashboard',
  '/users',
  '/products',
  '/rfq',
  '/orders',
  '/payments',
  '/profile',
]) {
  test(`Unauthenticated production access denied: ${route}`, async ({
    page,
  }) => {
    await page.goto(`${production}${route}`)

    await expect(page).toHaveURL(/\/login$/)

    await expect(page.locator('#email')).toBeVisible()

    await expect(
      page.locator('#workspace-main-content')
    ).toHaveCount(0)
  })
}
