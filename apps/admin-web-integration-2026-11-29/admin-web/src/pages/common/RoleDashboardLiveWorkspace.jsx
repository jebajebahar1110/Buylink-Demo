import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardNotifications from './DashboardNotifications.jsx'

import { getDashboard } from '../../services/api/adminApi'
import { getPurchasingAnalytics } from '../../services/api/analyticsApi'
import { getDiscrepancies } from '../../services/api/deliveryApi'
import {
  getFinanceDeliveryHandoffs,
  getShopAdvances,
} from '../../services/api/financeApi'
import { roles } from '../../utils/access'
import { getLiveModules } from '../../utils/liveAccess'
import { resolveAuthorizedWidgets } from '../../utils/roleDashboardAccess'

function formatLkr(value) {
  const num = Number(value)
  if (!Number.isFinite(num)) return 'Not available'
  return new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
  }).format(num)
}

function WidgetSection({ title, description, linkTo, linkLabel, state, children }) {
  return (
    <section className="management-card">
      <div className="workflow-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {linkTo && (
          <Link className="secondary-button" to={linkTo}>
            {linkLabel || 'Open Module'}
          </Link>
        )}
      </div>

      {state.status === 'loading' && (
        <p role="status">Loading {title.toLowerCase()}…</p>
      )}

      {state.status === 'unauthorized' && (
        <div className="readonly-notice" role="status">
          Access denied for this summary widget.
        </div>
      )}

      {state.status === 'error' && (
        <div className="form-error" role="alert">
          {state.error || `Unable to load ${title.toLowerCase()}.`}
        </div>
      )}

      {state.status === 'loaded' && children}
    </section>
  )
}

function RoleDashboardLiveWorkspace({ user, onLogout }) {
  const widgets = resolveAuthorizedWidgets(user)
  const [states, setStates] = useState({})

  const roleLabel = roles[user?.role] || 'Association Member'
  const authorizedModules = getLiveModules(user).filter(
    item => item.path !== '/dashboard' && item.path !== '/profile'
  )

  const hasAnyWidget = Object.values(widgets).some(Boolean)

  useEffect(() => {
    let active = true

    async function loadWidget(key, fn) {
      setStates(prev => ({
        ...prev,
        [key]: { status: 'loading', data: null, error: '' },
      }))

      try {
        const data = await fn()
        if (!active) return
        setStates(prev => ({
          ...prev,
          [key]: { status: 'loaded', data, error: '' },
        }))
      } catch (err) {
        if (!active) return
        if (err?.status === 401) {
          onLogout()
          return
        }
        if (err?.status === 403) {
          setStates(prev => ({
            ...prev,
            [key]: { status: 'unauthorized', data: null, error: err.message || 'Access denied.' },
          }))
          return
        }
        setStates(prev => ({
          ...prev,
          [key]: { status: 'error', data: null, error: err?.message || 'Unable to load summary.' },
        }))
      }
    }

    const tasks = []
    if (widgets.associationSummary) {
      tasks.push(loadWidget('associationSummary', () => getDashboard()))
    }
    if (widgets.purchasingSummary) {
      tasks.push(loadWidget('purchasingSummary', () => getPurchasingAnalytics()))
    }
    if (widgets.discrepancySummary) {
      tasks.push(loadWidget('discrepancySummary', () => getDiscrepancies()))
    }
    if (widgets.shopAdvancesSummary) {
      tasks.push(loadWidget('shopAdvancesSummary', () => getShopAdvances({ limit: 50, offset: 0 })))
    }
    if (widgets.financeHandoffsSummary) {
      tasks.push(loadWidget('financeHandoffsSummary', () => getFinanceDeliveryHandoffs()))
    }

    Promise.allSettled(tasks)

    return () => {
      active = false
    }
  }, [
    widgets.associationSummary,
    widgets.purchasingSummary,
    widgets.discrepancySummary,
    widgets.shopAdvancesSummary,
    widgets.financeHandoffsSummary,
    onLogout,
  ])

  const getState = key => states[key] || { status: 'loading', data: null, error: '' }

  const assocState = getState('associationSummary')
  const purchState = getState('purchasingSummary')
  const discState = getState('discrepancySummary')
  const advState = getState('shopAdvancesSummary')
  const handoffState = getState('financeHandoffsSummary')

  return (
    <div className="bl-dashboard">
      <section className="bl-welcome">
        <div>
          <span className="bl-welcome-role">{roleLabel}</span>
          <h1>{roleLabel} Dashboard</h1>
          <p>
            Read-only operational summary for {user?.name || 'your account'} based on
            verified association records and assigned permissions.
          </p>
        </div>
      </section>

      <DashboardNotifications onLogout={onLogout} />

      {!hasAnyWidget && (
        <section className="management-card">
          <h2>No Summary Widgets Available</h2>
          <p>
            No dashboard summary permissions are assigned to this account. Use the
            authorized modules below to access your workspace.
          </p>
        </section>
      )}

      {widgets.associationSummary && (
        <WidgetSection
          title="Association Summary"
          description="Active areas, shops, and association user counts."
          state={assocState}
        >
          <div className="analytics-summary-grid">
            <section className="finance-summary-card">
              <span className="finance-summary-label">Areas (Active / Total)</span>
              <strong className="finance-summary-value">
                {assocState.data?.areas?.active ?? 0} / {assocState.data?.areas?.total ?? 0}
              </strong>
            </section>
            <section className="finance-summary-card">
              <span className="finance-summary-label">Shops (Active / Total)</span>
              <strong className="finance-summary-value">
                {assocState.data?.shops?.active ?? 0} / {assocState.data?.shops?.total ?? 0}
              </strong>
            </section>
            <section className="finance-summary-card">
              <span className="finance-summary-label">Users (Active / Total)</span>
              <strong className="finance-summary-value">
                {assocState.data?.users?.active ?? 0} / {assocState.data?.users?.total ?? 0}
              </strong>
            </section>
          </div>
        </WidgetSection>
      )}

      {widgets.purchasingSummary && (
        <WidgetSection
          title="Purchasing Cycle Summary"
          description="Association-wide cycles, participating shops, and issued PO values."
          linkTo="/purchasing-analytics"
          linkLabel="View Purchasing Analytics"
          state={purchState}
        >
          {purchState.data?.summary?.totalCycles === 0 ? (
            <p>No active purchasing cycles recorded yet for this association.</p>
          ) : (
            <div className="analytics-summary-grid">
              <section className="finance-summary-card">
                <span className="finance-summary-label">Purchasing Cycles</span>
                <strong className="finance-summary-value">
                  {purchState.data?.summary?.totalCycles ?? 0}
                </strong>
              </section>
              <section className="finance-summary-card">
                <span className="finance-summary-label">Completed Cycles</span>
                <strong className="finance-summary-value">
                  {purchState.data?.summary?.completedCycles ?? 0}
                </strong>
              </section>
              <section className="finance-summary-card">
                <span className="finance-summary-label">Participating Shops</span>
                <strong className="finance-summary-value">
                  {purchState.data?.summary?.participatingShops ?? 0}
                </strong>
              </section>
              <section className="finance-summary-card">
                <span className="finance-summary-label">Issued PO Value</span>
                <strong className="finance-summary-value">
                  {formatLkr(purchState.data?.summary?.totalPurchaseValue)}
                </strong>
              </section>
            </div>
          )}
        </WidgetSection>
      )}

      {widgets.discrepancySummary && (
        <WidgetSection
          title="Delivery Discrepancies"
          description="Reported delivery discrepancies requiring purchasing review."
          linkTo="/discrepancies"
          linkLabel="Review Discrepancies"
          state={discState}
        >
          {Array.isArray(discState.data) && discState.data.length === 0 ? (
            <p>No delivery discrepancies reported for this association.</p>
          ) : (
            <div className="analytics-summary-grid">
              <section className="finance-summary-card">
                <span className="finance-summary-label">Total Discrepancies</span>
                <strong className="finance-summary-value">
                  {(discState.data || []).length}
                </strong>
              </section>
              <section className="finance-summary-card">
                <span className="finance-summary-label">Open Discrepancies</span>
                <strong className="finance-summary-value">
                  {(discState.data || []).filter(item => item.status === 'OPEN').length}
                </strong>
              </section>
            </div>
          )}
        </WidgetSection>
      )}

      {widgets.shopAdvancesSummary && (
        <WidgetSection
          title="Shop Advances Summary"
          description="Read-only overview of recorded shop advance obligations."
          linkTo="/shop-advances"
          linkLabel="View Shop Advances"
          state={advState}
        >
          {(advState.data?.items || []).length === 0 ? (
            <p>No shop advance records found for this association.</p>
          ) : (
            <div className="analytics-summary-grid">
              <section className="finance-summary-card">
                <span className="finance-summary-label">Total Advance Records</span>
                <strong className="finance-summary-value">
                  {advState.data?.pagination?.total ?? advState.data?.items?.length ?? 0}
                </strong>
              </section>
              <section className="finance-summary-card">
                <span className="finance-summary-label">Pending Advances</span>
                <strong className="finance-summary-value">
                  {(advState.data?.items || []).filter(item => item.status === 'PENDING').length}
                </strong>
              </section>
            </div>
          )}
        </WidgetSection>
      )}

      {widgets.financeHandoffsSummary && (
        <WidgetSection
          title="Delivery-to-Finance Handoffs"
          description="Operational discrepancy handoffs ready for finance invoice review."
          linkTo="/invoices"
          linkLabel="Open Supplier Invoices"
          state={handoffState}
        >
          {(handoffState.data || []).length === 0 ? (
            <p>No delivery-to-finance handoffs pending.</p>
          ) : (
            <div className="analytics-summary-grid">
              <section className="finance-summary-card">
                <span className="finance-summary-label">Handoff Notifications</span>
                <strong className="finance-summary-value">
                  {(handoffState.data || []).length}
                </strong>
              </section>
            </div>
          )}
        </WidgetSection>
      )}

      {authorizedModules.length > 0 && (
        <section className="management-card">
          <h2>Authorized Modules</h2>
          <div className="bl-quick-links">
            {authorizedModules.map(item => (
              <Link className="bl-quick-link" key={item.path} to={item.path}>
                {item.title}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

export default RoleDashboardLiveWorkspace
