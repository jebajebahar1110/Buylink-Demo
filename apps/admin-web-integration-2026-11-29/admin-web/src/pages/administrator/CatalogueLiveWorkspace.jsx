import { useEffect, useRef, useState } from 'react'

import LiveCategoryManagement from './LiveCategoryManagement'
import LiveProductManagement from './LiveProductManagement'

import {
  getCategories,
  getBrands,
  getUnits,
  getProducts,
  createCategory,
  createBrand,
  createUnit,
  createProduct,
  updateProduct,
  updateProductStatus,
} from '../../services/api/catalogueApi'

import { hasRole } from '../../utils/authSession'

async function loadCatalogue(path) {
  if (path === '/categories') {
    return {
      categories: await getCategories(),
    }
  }

  const [records, categories, brands, units] =
    await Promise.all([
      getProducts(),
      getCategories(),
      getBrands(),
      getUnits(),
    ])

  return { records, categories, brands, units }
}

function CatalogueLiveWorkspace({
  user,
  path,
  onLogout,
}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const busy = useRef(false)
  const canManage = hasRole(user, 'ASSOCIATION_ADMIN')

  useEffect(() => {
    let active = true

    async function load() {
      try {
        const result = await loadCatalogue(path)

        if (active) {
          setData(result)
          setError('')
        }
      } catch (error) {
        if (!active) return

        if (error.status === 401) {
          onLogout()
          return
        }

        setError(error.message || 'Unable to load catalogue.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [path, onLogout, reloadKey])

  function retry() {
    setLoading(true)
    setError('')
    setReloadKey(value => value + 1)
  }

  async function execute(operation, message) {
    if (!canManage || loading || error || busy.current) {
      throw new Error('Operation is not currently available.')
    }

    busy.current = true
    setSuccess('')

    try {
      try {
        await operation()
      } catch (error) {
        if (error.status === 401) onLogout()
        throw error
      }

      setSuccess(message)

      try {
        setData(await loadCatalogue(path))
      } catch (error) {
        if (error.status === 401) {
          onLogout()
          return
        }

        setError(
          'Changes were saved, but records could not be refreshed. ' +
          error.message
        )
      }
    } finally {
      busy.current = false
    }
  }

  function saveProduct(form, record) {
    return execute(
      () => record
        ? updateProduct(record.id, form, record)
        : createProduct(form),
      record ? 'Product updated.' : 'Product created.'
    )
  }

  function changeProductStatus(form) {
    const product = data.records?.find(
      item => String(item.id) === String(form.productId)
    )

    if (!product) {
      throw new Error('Product is unavailable.')
    }

    if (product.status === form.status) {
      throw new Error('Product already has this status.')
    }

    return execute(
      () => updateProductStatus(product.id, form.status),
      'Product status updated.'
    )
  }

  if (loading) {
    return (
      <section className="dashboard-panel">
        <p role="status">Loading catalogue records...</p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="dashboard-panel">
        <div className="form-error" role="alert">
          {error}
        </div>

        <button
          type="button"
          className="secondary-button"
          onClick={retry}
        >
          Retry
        </button>
      </section>
    )
  }

  if (!data) return null

  return (
    <>
      {success && (
        <div className="readonly-notice" role="status">
          {success}
        </div>
      )}

      {path === '/categories' ? (
        <LiveCategoryManagement
          records={data.categories}
          canManage={canManage}
          onCreate={form => execute(
            () => createCategory(form),
            'Category created.'
          )}
          onRefresh={retry}
          refreshSignal={reloadKey}
        />
      ) : (
        <LiveProductManagement
          records={data.records}
          categories={data.categories}
          brands={data.brands}
          units={data.units}
          canManage={canManage}
          onSave={saveProduct}
          onStatusChange={changeProductStatus}
          onCreateBrand={form => execute(
            () => createBrand(form),
            'Brand created.'
          )}
          onCreateUnit={form => execute(
            () => createUnit(form),
            'Unit created.'
          )}
          onRefresh={retry}
          refreshSignal={reloadKey}
        />
      )}
    </>
  )
}

export default CatalogueLiveWorkspace