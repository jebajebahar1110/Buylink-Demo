import { useEffect, useState } from 'react'

import SupplierManagement from './SupplierManagement'
import SupplierApplications from './SupplierApplications'
import SupplierOffers from './SupplierOffers'
import { supplierApi } from '../../services/api/supplierApi'
import { hasRole } from '../../utils/authSession'

const viewRoles = {
  '/suppliers': [
    'ASSOCIATION_ADMIN',
    'PURCHASING_OFFICER',
    'FINANCE_OFFICER',
    'ASSOCIATION_COMMITTEE',
  ],
  '/supplier-applications': ['ASSOCIATION_ADMIN'],
  '/supplier-offers': [
    'ASSOCIATION_ADMIN',
    'PURCHASING_OFFICER',
    'ASSOCIATION_COMMITTEE',
  ],
}

function canViewSupplierPath(user, path) {
  const allowed = viewRoles[path]
  if (!allowed || !user?.accessScope?.associationId) return false
  return allowed.some(role => hasRole(user, role))
}

function formatOfferRecord(item) {
  return {
    ...item,
    submittedDate: item.submittedDate
      ? String(item.submittedDate).slice(0, 10)
      : '—',
    totalAmount:
      item.totalAmount != null
        ? `${item.currencyCode || 'LKR'} ${item.totalAmount}`
        : '—',
  }
}

function formatApplicationRecord(item) {
  return {
    ...item,
    submittedDate: item.submittedDate
      ? String(item.submittedDate).slice(0, 10)
      : '—',
  }
}

function SupplierLiveWorkspace({ user, path, onLogout, api = supplierApi }) {
  const [records, setRecords] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const canView = canViewSupplierPath(user, path)

  useEffect(() => {
    let active = true

    async function load() {
      if (!canView) {
        if (active) {
          setRecords([])
          setLoadError('You do not have permission to view this module.')
          setLoading(false)
        }
        return
      }

      setLoading(true)

      try {
        let result
        if (path === '/suppliers') {
          result = await api.listSuppliers({ page: 1, limit: 100 })
          if (active) {
            setRecords(Array.isArray(result?.items) ? result.items : [])
          }
        } else if (path === '/supplier-applications') {
          result = await api.listSupplierApplications({ page: 1, limit: 100 })
          if (active) {
            const items = Array.isArray(result?.items) ? result.items : []
            setRecords(items.map(formatApplicationRecord))
          }
        } else if (path === '/supplier-offers') {
          result = await api.listSupplierOffers({ page: 1, limit: 100 })
          if (active) {
            const items = Array.isArray(result?.items) ? result.items : []
            setRecords(items.map(formatOfferRecord))
          }
        } else {
          throw new Error('Unsupported supplier module.')
        }

        if (active) {
          setLoadError('')
        }
      } catch (error) {
        if (!active) return

        if (error.status === 401) {
          onLogout?.()
          return
        }

        setRecords([])
        setLoadError(error.message || 'Unable to load supplier records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [path, user, canView, onLogout, api, reloadKey])

  async function handleReview({ id, decision, remarks }) {
    try {
      await api.reviewSupplierApplication(id, { decision, remarks })
      setNotice('Supplier application review recorded.')
      setReloadKey(value => value + 1)
    } catch (error) {
      if (error.status === 401) {
        onLogout?.()
      } else if (error.status === 409) {
        setReloadKey(value => value + 1)
        throw new Error(
          error.message ||
            'This application has already been reviewed. The list has been refreshed.',
          { cause: error }
        )
      }
      throw error
    }
  }

  async function handleCreateSupplier(form) {
    setNotice('')
    try {
      const created = await api.createSupplier(form)
      setNotice(`Supplier ${created.name} (${created.supplierCode}) onboarded and activated.`)
      setReloadKey(value => value + 1)
    } catch (error) {
      if (error.status === 401) {
        onLogout?.()
      }
      throw error
    }
  }

  function handleRefresh() {
    setNotice('')
    setReloadKey(value => value + 1)
  }

  if (path === '/suppliers') {
    return (
      <>
        {notice && (
          <div className="readonly-notice" role="status">
            {notice}
          </div>
        )}
        <SupplierManagement
          records={records}
          canManage={false}
          canCreate={canView && hasRole(user, 'ASSOCIATION_ADMIN')}
          onCreate={handleCreateSupplier}
          loading={loading}
          loadError={loadError}
          onRefresh={handleRefresh}
          refreshSignal={reloadKey}
        />
      </>
    )
  }

  if (path === '/supplier-applications') {
    return (
      <SupplierApplications
        records={records}
        canManage={canView && hasRole(user, 'ASSOCIATION_ADMIN')}
        onReview={handleReview}
        loading={loading}
        loadError={loadError}
        onRefresh={handleRefresh}
        refreshSignal={reloadKey}
      />
    )
  }

  if (path === '/supplier-offers') {
    return (
      <SupplierOffers
        records={records}
        canManage={false}
        loading={loading}
        loadError={loadError}
        onRefresh={handleRefresh}
        refreshSignal={reloadKey}
      />
    )
  }

  return null
}

export default SupplierLiveWorkspace
