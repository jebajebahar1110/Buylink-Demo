import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'

const readSource = (path) =>
  readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

const layout = readSource(
  'src/components/layout/DashboardLayout.jsx'
)
const login = readSource(
  'src/pages/auth/LoginPage.jsx'
)
const management = readSource(
  'src/components/common/ManagementPage.jsx'
)
const workflow = readSource(
  'src/components/common/WorkflowForm.jsx'
)
const css = readSource('src/App.css')

test('Official BuyLink logo asset exists', () => {
  assert.ok(
    existsSync(
      new URL('../public/buylink-logo.png', import.meta.url)
    )
  )
})

test('Dashboard uses official logo asset', () => {
  assert.ok(layout.includes('buylink-logo.png'))
})

test('Dashboard contains skip navigation', () => {
  assert.ok(layout.includes('Skip to main content'))
})

test('Skip link has a matching target', () => {
  assert.ok(layout.includes('href="#workspace-main-content"'))
  assert.ok(layout.includes('id="workspace-main-content"'))
})

test('Main content accepts programmatic focus', () => {
  assert.ok(layout.includes('tabIndex={-1}'))
})

test('Login form exposes busy state', () => {
  assert.ok(login.includes('aria-busy={loading}'))
})

test('Management search has an accessible label', () => {
  assert.ok(management.includes('aria-label={`Search'))
})

test('Management table exposes loading state', () => {
  assert.ok(management.includes('aria-busy={loading}'))
})

test('Management table contains column scopes', () => {
  assert.ok(management.includes('scope="col"'))
})

test('Modal contains matching heading references', () => {
  assert.ok(
    management.includes('aria-labelledby={`${formId}-modal-title`}')
  )
  assert.ok(
    management.includes('id={`${formId}-modal-title`}')
  )
})

test('Management form exposes saving state', () => {
  assert.ok(management.includes('aria-busy={saving}'))
})

test('Workflow form exposes saving state', () => {
  assert.ok(workflow.includes('aria-busy={saving}'))
})

test('Mobile responsive rules are retained', () => {
  assert.ok(css.includes('@media (max-width: 550px)'))
})

test('Tablet responsive rules are retained', () => {
  assert.ok(css.includes('@media (max-width: 900px)'))
})

test('Reduced motion preference is retained', () => {
  assert.ok(css.includes('prefers-reduced-motion: reduce'))
})

test('Keyboard focus styling is retained', () => {
  assert.ok(css.includes(':focus-visible'))
})
