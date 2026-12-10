import { useEffect, useState } from 'react'

import AnalyticsWorkspace from './AnalyticsWorkspace'
import {
  getDemandAnalysis,
  getPurchasingAnalytics,
} from '../../services/api/analyticsApi'
import { hasPermission, hasRole } from '../../utils/authSession'

function AnalyticsLiveWorkspace({ user, path, onLogout }) {
  const [records, setRecords] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const canReadSummary =
    (hasRole(user, 'ASSOCIATION_COMMITTEE') || hasRole(user, 'PURCHASING_OFFICER')) &&
    hasPermission(user, 'purchasing.summary.read')

  useEffect(() => {
    let active = true

    async function loadAnalytics() {
      if (!canReadSummary) return
      setLoading(true)
      setLoadError('')
      try {
        const loader =
          path === '/demand-analysis' ? getDemandAnalysis : getPurchasingAnalytics
        const data = await loader()
        if (active) {
          setRecords(data.items || [])
          setSummary(data.summary || null)
        }
      } catch (err) {
        if (!active) return
        if (err.status === 401) {
          onLogout()
          return
        }
        setLoadError(err.message || 'Unable to load analytics records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    loadAnalytics()
    return () => {
      active = false
    }
  }, [path, canReadSummary, onLogout, reloadKey])

  function handleRefresh() {
    if (!canReadSummary) return
    setLoading(true)
    setLoadError('')
    setReloadKey(value => value + 1)
  }

  if (!canReadSummary) {
    return (
      <section className="management-card">
        <h2>Access Denied</h2>
        <p>Required purchasing summary permission is not available.</p>
      </section>
    )
  }

  return (
    <AnalyticsWorkspace
      path={path}
      records={records}
      summary={summary}
      loading={loading}
      loadError={loadError}
      onRefresh={handleRefresh}
      refreshSignal={reloadKey}
    />
  )
}

export default AnalyticsLiveWorkspace
