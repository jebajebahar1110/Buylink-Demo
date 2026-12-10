import { useEffect, useState } from 'react'

import AdminDashboard from './AdminDashboard'
import AssociationProfile from './AssociationProfile'
import AreaManagement from './AreaManagement'
import ShopManagement from './ShopManagement'
import LiveUserManagement from './LiveUserManagement'
import LiveRolesPermissions from './LiveRolesPermissions'

import {
  getDashboard,
  getAssociation,
  updateAssociation,
  getAreas,
  createArea,
  updateArea,
  getShops,
  createShop,
  updateShop,
  getUsers,
  createUser,
  updateUserStatus,
  addUserRole,
  assignShopOwner,
  revokeShopOwner,
  getRoles,
} from '../../services/api/adminApi'

import { hasPermission, hasRole } from '../../utils/authSession'

const readPermissions = {
  '/dashboard': 'association.dashboard.read',
  '/association': 'association.view',
  '/areas': 'areas.view',
  '/shops': 'shops.view',
  '/users': 'users.view',
  '/roles': 'roles.view',
}

const writePermissions = {
  '/association': 'association.update',
  '/areas': 'areas.manage',
  '/shops': 'shops.manage',
  '/users': 'users.manage',
}

function canProvisionShopOwners(user) {
  return Boolean(
    user?.accessScope?.associationId &&
    hasRole(user, 'ASSOCIATION_ADMIN') &&
    hasPermission(user, 'users.view') &&
    hasPermission(user, 'shops.view') &&
    hasPermission(user, 'shops.manage')
  )
}

async function loadRecords(path, user) {
  switch (path) {
    case '/dashboard': {
      const dashboard = await getDashboard()
      const association = hasPermission(user, 'association.view')
        ? await getAssociation()
        : null

      return { dashboard, association }
    }

    case '/association':
      return { association: await getAssociation() }

    case '/areas':
      return { records: await getAreas() }

    case '/shops': {
      const records = await getShops()

      const areas = hasPermission(user, 'areas.view')
        ? await getAreas()
        : []

      return { records, areas }
    }

    case '/users': {
      const records = await getUsers()

      const roleRecords = hasPermission(user, 'roles.view')
        ? await getRoles()
        : []

      let shops = []
      let shopError = ''

      if (canProvisionShopOwners(user)) {
        try {
          shops = await getShops()

          if (!Array.isArray(shops)) {
            throw new Error('Invalid shop directory response.')
          }
        } catch (error) {
          if (error.status === 401) throw error

          shopError =
            error.message || 'Shop directory is unavailable.'
        }
      }

      return { records, roleRecords, shops, shopError }
    }

    case '/roles':
      return { records: await getRoles() }

    default:
      throw new Error('Unsupported administration module.')
  }
}

function AdminLiveWorkspace({ user, path, onLogout }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const canView =
    hasRole(user, 'ASSOCIATION_ADMIN') &&
    hasPermission(user, readPermissions[path])

  const canManage =
    canView &&
    hasPermission(user, writePermissions[path])

  const canProvision =
    canView &&
    path === '/users' &&
    canProvisionShopOwners(user)

  const canAssign =
    canView &&
    path === '/users' &&
    hasPermission(user, 'roles.assign') &&
    hasPermission(user, 'roles.view')

  useEffect(() => {
    let active = true

    async function load() {
      try {
        if (!canView) return

        const result = await loadRecords(path, user)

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

        setError(error.message || 'Unable to load records.')
      } finally {
        if (active) setLoading(false)
      }
    }

    load()

    return () => {
      active = false
    }
  }, [path, user, canView, onLogout, reloadKey])

  function retry() {
    setLoading(true)
    setError('')
    setReloadKey(value => value + 1)
  }

  async function execute(operation, message, allowed) {
    if (!allowed || loading || error) {
      throw new Error('Operation is not authorised.')
    }

    setSuccess('')

    try {
      await operation()
    } catch (error) {
      if (error.status === 401) onLogout()
      throw error
    }

    setSuccess(message)

    try {
      setData(await loadRecords(path, user))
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
  }

  function saveAssociation(form) {
    return execute(
      () => updateAssociation(form),
      'Association profile updated.',
      canManage
    )
  }

  function saveArea(form, record) {
    return execute(
      () => record
        ? updateArea(record.id, form)
        : createArea(form),
      record ? 'Area updated.' : 'Area created.',
      canManage
    )
  }

  function saveShop(form, record) {
    return execute(
      () => record
        ? updateShop(record.id, form)
        : createShop(form),
      record ? 'Shop updated.' : 'Shop created.',
      canManage && hasPermission(user, 'areas.view')
    )
  }

  function saveUser(form) {
    const selectedRole = data.roleRecords?.find(
      role => role.role_code === form.role
    )

    if (!selectedRole || !Number.isSafeInteger(Number(selectedRole.id)) || Number(selectedRole.id) <= 0) {
      throw new Error('Select an approved backend role.')
    }

    return execute(
      () => createUser({ ...form, roleId: Number(selectedRole.id) }),
      'User account created.',
      canManage && hasPermission(user, 'roles.view')
        && hasPermission(user, 'roles.assign')
    )
  }

  function changeStatus(form) {
    const target = data.records?.find(
      item => String(item.id) === String(form.userId)
    )

    if (!target || String(target.id) === String(user.id)) {
      throw new Error('Select another valid account.')
    }

    return execute(
      () => updateUserStatus(target.id, form.status),
      'Account status updated.',
      canManage
    )
  }

  function assignRole(form) {
    const target = data.records?.find(
      item => String(item.id) === String(form.userId)
    )

    const role = data.roleRecords?.find(
      item => item.role_code === form.role
    )

    if (!target || !role ||
        String(target.id) === String(user.id)) {
      throw new Error('Select a valid account and role.')
    }

    return execute(
      () => addUserRole(target.id, role.id),
      'Role assigned successfully.',
      canAssign
    )
  }

  function resolveShopOwnerSelection(form, requireActiveShop) {
    if (!canProvision || data?.shopError) {
      throw new Error('Shop provisioning is unavailable or not authorised.')
    }

    const owner = data?.records?.find(
      item =>
        String(item.id) === String(form.userId) &&
        String(item.associationId) ===
          String(user.accessScope.associationId) &&
        String(item.id) !== String(user.id) &&
        item.roles?.some(
          role => role.role_code === 'SHOP_OWNER'
        )
    )

    const shop = data?.shops?.find(
      item => String(item.id) === String(form.shopId)
    )

    if (!owner || !shop) {
      throw new Error('Select a valid association Shop Owner and shop.')
    }

    if (requireActiveShop && shop.status !== 'ACTIVE') {
      throw new Error('Select an active shop.')
    }

    return { owner, shop }
  }

  function assignOwnerShop(form) {
    const { owner, shop } =
      resolveShopOwnerSelection(form, true)

    return execute(
      () => assignShopOwner(shop.id, owner.id),
      'Shop assignment saved. Operational status requires owner-session verification.',
      canProvision
    )
  }

  function revokeOwnerShop(form) {
    const { owner, shop } =
      resolveShopOwnerSelection(form, false)

    return execute(
      () => revokeShopOwner(shop.id, owner.id),
      'Shop assignment revoked.',
      canProvision
    )
  }

  if (!canView) {
    return (
      <section className="dashboard-panel">
        <h2>Access Denied</h2>
        <p>Required backend permission is not available.</p>
      </section>
    )
  }

  if (loading) {
    return (
      <section className="dashboard-panel">
        <p role="status">Loading BuyLink records...</p>
      </section>
    )
  }

  if (error) {
    return (
      <section className="dashboard-panel">
        <div className="form-error" role="alert">{error}</div>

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

      {path === '/dashboard' && (
        <AdminDashboard
          dashboard={data.dashboard}
          association={data.association}
        />
      )}

      {path === '/association' && (
        <AssociationProfile
          association={data.association}
          canManage={canManage}
          onSave={saveAssociation}
        />
      )}

      {path === '/areas' && (
        <AreaManagement
          records={data.records}
          canManage={canManage}
          onSave={saveArea}
          onRefresh={retry}
          refreshSignal={reloadKey}
        />
      )}

      {path === '/shops' && (
        <ShopManagement
          records={data.records}
          areas={data.areas}
          canManage={
            canManage && hasPermission(user, 'areas.view')
          }
          onSave={saveShop}
          onRefresh={retry}
          refreshSignal={reloadKey}
        />
      )}

      {path === '/users' && (
        <LiveUserManagement
          records={data.records}
          roleRecords={data.roleRecords}
          shops={canProvision ? data.shops : []}
          shopError={canProvision ? data.shopError : ''}
          associationId={user.accessScope?.associationId}
          canProvision={canProvision}
          onAssignShop={assignOwnerShop}
          onRevokeShop={revokeOwnerShop}
          currentUserId={user.id}
          canCreate={
            canManage &&
            hasPermission(user, 'roles.view') &&
            hasPermission(user, 'roles.assign')
          }
          canAssign={canAssign}
          canChangeStatus={canManage}
          onCreate={saveUser}
          onAssign={assignRole}
          onStatusChange={changeStatus}
          onRefresh={retry}
          refreshSignal={reloadKey}
        />
      )}

      {path === '/roles' && (
        <LiveRolesPermissions records={data.records} />
      )}
    </>
  )
}

export default AdminLiveWorkspace