import { test, expect } from '@playwright/test'
import {
  roles,
  modules,
  getModules,
  canAccess,
} from '../src/utils/access.js'

test.beforeEach(async ({ page }) => {
  // Prevent real API calls during preview-only testing.
  await page.route('**/api/v1/**', route => route.abort())
})

function collectErrors(page) {
  const errors = []

  page.on('pageerror', error => {
    errors.push(error.message)
  })

  return errors
}

async function checkOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }))

  expect(
    dimensions.document,
    'Unexpected horizontal page overflow'
  ).toBeLessThanOrEqual(dimensions.viewport + 2)
}

async function openPreview(page, role, path) {
  const response = await page.goto(
    `/__preview/${role}${path}`
  )

  expect(response?.ok()).toBeTruthy()

  await expect(
    page.locator('#workspace-main-content')
  ).toBeVisible()

  await expect(
    page.getByText('Local UI Preview', { exact: true })
  ).toBeVisible()
}

test('Login page renders without runtime errors', async ({
  page,
}, testInfo) => {
  const errors = collectErrors(page)

  await page.goto('/login')

  await expect(
    page.getByRole('heading', { name: 'Welcome Back' })
  ).toBeVisible()

  await expect(
    page.getByLabel('Email Address')
  ).toBeVisible()

  await expect(
    page.getByLabel('Password', { exact: true })
  ).toBeVisible()

  await expect(
    page.getByRole('button', { name: 'Sign In', exact: true })
  ).toBeVisible()

  await checkOverflow(page)

  await page.screenshot({
    path: testInfo.outputPath('login.png'),
    fullPage: true,
  })

  expect(errors).toEqual([])
})

test('Password visibility toggle works', async ({ page }) => {
  await page.goto('/login')

  const password = page.getByLabel('Password', {
    exact: true,
  })

  await expect(password).toHaveAttribute('type', 'password')

  await page.getByRole('button', {
    name: 'Show',
    exact: true,
  }).click()

  await expect(password).toHaveAttribute('type', 'text')

  await page.getByRole('button', {
    name: 'Hide',
    exact: true,
  }).click()

  await expect(password).toHaveAttribute('type', 'password')
})

test('Empty login cannot submit', async ({ page }) => {
  await page.goto('/login')

  await page.getByRole('button', {
    name: 'Sign In',
    exact: true,
  }).click()

  const valid = await page.locator('#email').evaluate(
    input => input.validity.valid
  )

  expect(valid).toBe(false)
  await expect(page).toHaveURL(/\/login$/)
})

for (const role of Object.keys(roles)) {
  test.describe(`${role} workspace`, () => {
    for (const module of modules.filter(
      item => canAccess(role, item.path)
    )) {
      test(`Render ${module.title} ${module.path}`, async ({
        page,
      }, testInfo) => {
        const errors = collectErrors(page)

        await openPreview(page, role, module.path)

        const main = page.locator('#workspace-main-content')

        await expect(main).not.toBeEmpty()

        const logo = page.locator('.bl-official-logo img')

        await expect(logo).toHaveAttribute(
          'src',
          /buylink-logo\.png$/
        )

        await expect.poll(
          () => logo.evaluate(
            image => image.complete && image.naturalWidth > 0
          )
        ).toBe(true)

        await checkOverflow(page)

        await page.screenshot({
          path: testInfo.outputPath('workspace.png'),
          fullPage: true,
        })

        expect(errors).toEqual([])
      })
    }

    test('Keyboard skip navigation', async ({ page }) => {
      await openPreview(page, role, '/dashboard')

      const skipLink = page.getByRole('link', {
        name: 'Skip to main content',
      })

      await skipLink.focus()
      await expect(skipLink).toBeFocused()

      await page.keyboard.press('Enter')

      await expect(
        page.locator('#workspace-main-content')
      ).toBeFocused()
    })

    test('Navigation links match preview access policy', async ({
      page,
    }) => {
      await openPreview(page, role, '/dashboard')

      const toggle = page.getByRole('button', {
        name: 'Toggle navigation',
      })

      if (await toggle.isVisible()) {
        await toggle.click()
        await expect(toggle).toHaveAttribute(
          'aria-expanded',
          'true'
        )
      }

      const navigation = page.getByRole('navigation', {
        name: 'Workspace navigation',
      })

      await expect(navigation).toBeVisible()

      const actual = await navigation
        .locator('a')
        .evaluateAll(links =>
          links.map(link => link.getAttribute('href')).sort()
        )

      const expected = getModules(role)
        .map(module => `/__preview/${role}${module.path}`)
        .sort()

      expect(actual).toEqual(expected)

      const target = getModules(role).find(
        module => module.path !== '/dashboard'
      )

      expect(target).toBeDefined()

      await navigation.locator(
        `a[href="/__preview/${role}${target.path}"]`
      ).click()

      await expect(page).toHaveURL(
        new RegExp(`/__preview/${role}${target.path}$`)
      )

      await expect(
        page.getByText('Local UI Preview', { exact: true })
      ).toBeVisible()
    })
  })
}

test('Product management search and add dialog', async ({
  page,
}, testInfo) => {
  await openPreview(page, 'administrator', '/products')

  const search = page.getByRole('searchbox')

  await expect(search).toBeVisible()

  await search.fill('BuyLink-audit-no-match')

  await expect(search).toHaveValue(
    'BuyLink-audit-no-match'
  )

  await search.clear()

  await expect(
    page.getByRole('table', { name: 'Product Management' })
  ).toBeVisible()

  await page.getByRole('button', {
    name: /Add Product/i,
  }).click()

  const dialog = page.getByRole('dialog')

  await expect(dialog).toBeVisible()

  await expect(
    dialog.locator('form')
  ).toBeVisible()

  await page.screenshot({
    path: testInfo.outputPath('product-dialog.png'),
    fullPage: true,
  })

  await checkOverflow(page)

  // No data is submitted.
})
