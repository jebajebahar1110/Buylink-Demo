import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

import {
  getDemandAnalysis,
  getPurchasingAnalytics,
} from '../src/services/api/analyticsApi.js'
import { analyticsModules } from '../src/pages/committee/analyticsModules.js'

const liveWorkspaceSource = readFileSync(
  new URL('../src/pages/committee/AnalyticsLiveWorkspace.jsx', import.meta.url),
  'utf8'
)

test('analyticsApi calls verified endpoints and validates summary/items response', async () => {
  const calls = []
  const mock = async path => {
    calls.push(path)
    return { summary: { totalCycles: 0 }, items: [] }
  }

  const cycles = await getPurchasingAnalytics(mock)
  const demand = await getDemandAnalysis(mock)

  assert.deepEqual(calls, [
    '/purchasing/analytics/cycles',
    '/purchasing/analytics/demand',
  ])
  assert.deepEqual(cycles, { summary: { totalCycles: 0 }, items: [] })
  assert.deepEqual(demand, { summary: { totalCycles: 0 }, items: [] })

  await assert.rejects(
    () => getPurchasingAnalytics(async () => ({ items: [] })),
    /Invalid purchasing analytics response/
  )
})

test('purchasing analytics UI omits completionRate and enforces read-only states', () => {
  const columns = analyticsModules['/purchasing-analytics'].columns.map(([key]) => key)
  assert.equal(columns.includes('completionRate'), false)

  assert.match(liveWorkspaceSource, /purchasing\.summary\.read/)
  assert.match(liveWorkspaceSource, /Access Denied/)
  assert.match(liveWorkspaceSource, /loading={loading}/)
  assert.match(liveWorkspaceSource, /loadError={loadError}/)
  assert.equal(liveWorkspaceSource.includes('WorkflowForm'), false)
})
