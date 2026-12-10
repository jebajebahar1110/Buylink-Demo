import ProductApprovalWorkspace from './pages/administrator/ProductApprovalWorkspace'
import { canAccessLive } from './utils/liveAccess.js'
import ProcurementLiveWorkspace from './pages/purchasing/ProcurementLiveWorkspace'
import DeliveryLiveWorkspace from './pages/purchasing/DeliveryLiveWorkspace'
import PurchasingLiveWorkspace from './pages/purchasing/PurchasingLiveWorkspace'
import CatalogueLiveWorkspace from './pages/administrator/CatalogueLiveWorkspace'
import { useState, useEffect, useCallback } from 'react'

import {
  login,
  getCurrentUser,
  logout as logoutRequest,
} from './services/api/authApi'

import {
  mapBackendUser,
  saveToken,
  getToken,
  getTokenExpiry,
  hasRole,
  hasPermission,
  clearSession,
  logoutSession,
} from './utils/authSession'

import AdminLiveWorkspace from './pages/administrator/AdminLiveWorkspace'
import AnalyticsLiveWorkspace from './pages/committee/AnalyticsLiveWorkspace'
import RoleDashboardLiveWorkspace from './pages/common/RoleDashboardLiveWorkspace'

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Link,
  useNavigate,
  useParams,
  useLocation,
} from 'react-router-dom'

import LoginPage from './pages/auth/LoginPage'



import DashboardLayout from './components/layout/DashboardLayout'

import AdminDashboard from './pages/administrator/AdminDashboard'
import AreaManagement from './pages/administrator/AreaManagement'
import ShopManagement from './pages/administrator/ShopManagement'
import UserManagement from './pages/administrator/UserManagement'
import AssociationProfile from './pages/administrator/AssociationProfile'
import RolesPermissions from './pages/administrator/RolesPermissions'

import RoleDashboard from './pages/common/RoleDashboard'
import ModulePage from './pages/common/ModulePage'

import {
  roles,
  modules,
  canAccess,
  canManageModule,
} from './utils/access'

import ProductManagement from './pages/administrator/ProductManagement'
import CategoryManagement from './pages/administrator/CategoryManagement'
import SupplierManagement from './pages/administrator/SupplierManagement'
import SupplierApplications from './pages/administrator/SupplierApplications'
import SupplierOffers from './pages/administrator/SupplierOffers'
import SupplierLiveWorkspace from './pages/administrator/SupplierLiveWorkspace'
import GovernanceLiveWorkspace from './pages/administrator/GovernanceLiveWorkspace'

import PurchasingWorkspace from './pages/purchasing/PurchasingWorkspace'
import FinanceLiveWorkspace from './pages/finance/FinanceLiveWorkspace'
import FinanceWorkspace from './pages/finance/FinanceWorkspace'
import AnalyticsWorkspace from './pages/committee/AnalyticsWorkspace'
import ProfilePage from './pages/common/ProfilePage'
import SettingsPage from './pages/administrator/SettingsPage'
import './App.css'

function RecoveryUnavailable() {
  return (
    <main className="login-page">
      <section className="dashboard-panel">
        <img
          src="/buylink-logo.png"
          alt="BuyLink"
          className="buylink-official-logo"
        />
        <h2>Account Recovery Unavailable</h2>
        <p>
          Online password recovery is not supported by
          the current backend. Contact your authorised
          association administrator for assistance.
        </p>
        <Link to="/login">Back to Sign In</Link>
      </section>
    </main>
  )
}

function AccessDenied() {
  return (
    <main className="login-page">
      <section className="dashboard-panel">

        <h2>Access Denied</h2>

        <p>
          You do not have permission to access this page.
        </p>

        <Link to="/login">
          Back to Sign In
        </Link>

      </section>
    </main>
  )
}

function Workspace({
  user,
  path,
  onLogout,
  preview = false,
  basePath = '',
}) {

  if (!(preview
    ? canAccess(user.role, path)
    : canAccessLive(user, path))) {
    return <AccessDenied />
  }

  if (!preview && path === '/product-approvals') {
    return (
      <DashboardLayout title="Product Approvals" user={user} onLogout={onLogout}>
        <ProductApprovalWorkspace user={user} onLogout={onLogout} />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    hasRole(user, 'ASSOCIATION_ADMIN') &&
    ['/dashboard', '/association', '/areas', '/shops', '/users', '/roles'].includes(path) &&
    (path !== '/dashboard' || hasPermission(user, 'association.dashboard.read'))
  ) {
    return (
      <DashboardLayout
        title={modules.find(item => item.path === path)?.title || 'Administration'}
        user={user}
        onLogout={onLogout}
      >
        <AdminLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/categories', '/products'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Product Catalogue'
        }
        user={user}
        onLogout={onLogout}
      >
        <CatalogueLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/cycles', '/requests', '/consolidation'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Purchasing'
        }
        user={user}
        onLogout={onLogout}
      >
        <PurchasingLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/rfq', '/quotations', '/selection', '/orders', '/allocations'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Procurement'
        }
        user={user}
        onLogout={onLogout}
      >
        <ProcurementLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/deliveries', '/discrepancies'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Delivery Monitoring'
        }
        user={user}
        onLogout={onLogout}
      >
        <DeliveryLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/invoices', '/payments', '/shop-advances'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Finance'
        }
        user={user}
        onLogout={onLogout}
      >
        <FinanceLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/suppliers', '/supplier-applications', '/supplier-offers'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Suppliers'
        }
        user={user}
        onLogout={onLogout}
      >
        <SupplierLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/settings', '/audit'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Governance'
        }
        user={user}
        onLogout={onLogout}
      >
        <GovernanceLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (
    !preview &&
    ['/purchasing-analytics', '/demand-analysis'].includes(path)
  ) {
    return (
      <DashboardLayout
        title={
          modules.find(item => item.path === path)?.title ||
          'Analytics'
        }
        user={user}
        onLogout={onLogout}
      >
        <AnalyticsLiveWorkspace
          key={path}
          user={user}
          path={path}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (!preview && path === '/dashboard') {
    return (
      <DashboardLayout
        title="Dashboard"
        user={user}
        onLogout={onLogout}
      >
        <RoleDashboardLiveWorkspace
          key={user.role}
          user={user}
          onLogout={onLogout}
        />
      </DashboardLayout>
    )
  }

  if (!preview && path === '/profile') {
    return (
      <DashboardLayout
        title="My Profile"
        user={user}
        onLogout={onLogout}
      >
        <section className="management-card">
          <h2>Authenticated Profile</h2>
          <p>Name: {user.name}</p>
          <p>Email: {user.email}</p>
          <p>Association ID: {user.associationId}</p>
          <p>Assigned Roles: {user.roleCodes.join(', ')}</p>
          <p className="readonly-notice">
            Profile editing and password changes are
            not connected to the current backend.
          </p>
        </section>
      </DashboardLayout>
    )
  }

  if (!preview && path !== '/profile') {
    return (
      <DashboardLayout
        title="Integration in progress"
        user={user}
        onLogout={onLogout}
      >
        <section className="dashboard-panel">
          <h2>Authentication Connected</h2>
          <p>
            Business modules are awaiting verified API integration.
          </p>
        </section>
      </DashboardLayout>
    )
  }

  const module = modules.find(
    (item) => item.path === path
  )

  const canManage =
  preview && canManageModule(user.role, path)

  const managementProps = {
    records: [],
    canManage,
    loadError: 'Backend connection is not available.',
  }

  let content

  switch (path) {
    case '/dashboard':
      content = user.role === 'administrator'
        ? <AdminDashboard />
        : (
          <RoleDashboard
            role={user.role}
            basePath={basePath}
          />
        )
      break

    case '/areas':
      content = (
        <AreaManagement {...managementProps} />
      )
      break

    case '/shops':
      content = (
        <ShopManagement {...managementProps} />
      )
      break

    case '/users':
      content = (
        <UserManagement {...managementProps} />
      )
      break

    case '/association':
      content = (
        <AssociationProfile canManage={canManage} />
      )
      break

    case '/roles':
      content = <RolesPermissions />
      break

    case '/products':
      content = <ProductManagement {...managementProps} />
      break

    case '/categories':
      content = <CategoryManagement {...managementProps} />
      break

    case '/suppliers':
      content = <SupplierManagement {...managementProps} />
      break

    case '/supplier-applications':
      content = <SupplierApplications {...managementProps} />
      break

    case '/supplier-offers':
      content = <SupplierOffers {...managementProps} />
      break

    case '/cycles':
    case '/requests':
    case '/consolidation':
    case '/rfq':
    case '/quotations':
    case '/selection':
    case '/orders':
    case '/allocations':
    case '/deliveries':
    case '/discrepancies':
      content = (
        <PurchasingWorkspace
          role={user.role}
          preview={preview}
          key={path}
          path={path}
          {...managementProps}
        />
      )
      break

    case '/shop-advances':
    case '/supplier-advances':
    case '/invoices':
    case '/payments':
    case '/adjustments':
    case '/reports':
      content = (
        <FinanceWorkspace
          role={user.role}
          preview={preview}
          key={path}
          path={path}
          {...managementProps}
        />
      )
      break

    case '/purchasing-analytics':
    case '/demand-analysis':
    case '/supplier-performance':
    case '/savings':
    case '/audit':
      content = (
        <AnalyticsWorkspace
          key={path}
          path={path}
          {...managementProps}
        />
      )
      break

    case '/profile':
      content = (
        <ProfilePage
          key={user.role}
          user={user}
          preview={preview}
        />
      )
      break

    case '/settings':
      content = (
        <SettingsPage {...managementProps} />
      )
      break

    default:
      content = (
        <ModulePage
          title={module?.title || 'Workspace'}
          description="This module has not been implemented yet."
        />
      )
  }

  return (
    <DashboardLayout
      title={module?.title || 'Dashboard'}
      user={user}
      onLogout={onLogout}
      preview={preview}
      basePath={basePath}
    >
      {content}
    </DashboardLayout>
  )
}

function DevelopmentPreview() {
  const { role, '*': page } = useParams()
  const navigate = useNavigate()

  if (!import.meta.env.DEV) {
    return <Navigate to="/login" replace />
  }

  if (!Object.hasOwn(roles, role)) {
    return <AccessDenied />
  }

  const path = `/${page || 'dashboard'}`

  return (
    <Workspace
      key={`${role}:${path}`}
      user={{
        name: 'UI Preview',
        role,
      }}
      path={path}
      preview
      basePath={`/__preview/${role}`}
      onLogout={() => navigate('/login')}
    />
  )
}

function ProtectedWorkspace({ user, onLogout }) {
  const location = useLocation()

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return (
    <Workspace
      key={location.pathname}
      user={user}
      path={location.pathname}
      onLogout={onLogout}
    />
  )
}

function App() {

  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(true)

  useEffect(() => {
    let active = true

    async function restoreSession() {
      try {
        const token = getToken()

        if (!token) return

        const response = await getCurrentUser(token)

        const authenticatedUser = mapBackendUser(
          response.data.user,
          response.data.accessScope
        )

        if (active) {
          setUser(authenticatedUser)
        }
      } catch {
        if (active) {
          clearSession()
          setUser(null)
        }
      } finally {
        if (active) {
          setInitializing(false)
        }
      }
    }

    restoreSession()

    return () => {
      active = false
    }
  }, [])

  async function handleAuthenticate(credentials) {
    clearSession()

    try {
      const response = await login(credentials)
      const token = response.data?.token

      if (!token || typeof token !== 'string') {
        throw new Error(
          'The server did not return a valid session token.'
        )
      }

      const currentUser = await getCurrentUser(token)

      const authenticatedUser = mapBackendUser(
        currentUser.data.user,
        currentUser.data.accessScope
      )

      saveToken(token)
      setUser(authenticatedUser)
    } catch (error) {
      clearSession()
      setUser(null)
      throw error
    }
  }

  const handleLogout = useCallback(async () => {
    try {
      const result = await logoutSession(logoutRequest)
      if (!result.serverRevoked && result.error) {
        console.warn('Signed out locally; server session revocation could not be confirmed.')
      }
    } finally {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    window.addEventListener(
      'buylink:session-expired',
      handleLogout
    )

    return () => {
      window.removeEventListener(
        'buylink:session-expired',
        handleLogout
      )
    }
  }, [handleLogout])

  useEffect(() => {
    if (!user) return

    const token = getToken()
    const expiry = token ? getTokenExpiry(token) : null

    let timeout

    function checkSession() {
      if (expiry === null || !getToken()) {
        handleLogout()
        return
      }

      const remaining = expiry - Date.now()

      if (remaining <= 0) {
        handleLogout()
        return
      }

      timeout = window.setTimeout(
        checkSession,
        Math.min(remaining, 2147483647)
      )
    }

    function checkOnFocus() {
      window.clearTimeout(timeout)
      checkSession()
    }

    checkSession()
    window.addEventListener('focus', checkOnFocus)

    return () => {
      window.clearTimeout(timeout)
      window.removeEventListener('focus', checkOnFocus)
    }
  }, [user, handleLogout])

  if (initializing) {
    return (
      <main className="login-page">
        <section className="dashboard-panel">
          <h2>BuyLink</h2>
          <p>Verifying your session...</p>
        </section>
      </main>
    )
  }


  return (
    <BrowserRouter>
      <Routes>

        <Route
          path="/"
          element={
            <Navigate
              to={user ? '/dashboard' : '/login'}
              replace
            />
          }
        />

        <Route
          path="/login"
          element={
            user ? (
              <Navigate to="/dashboard" replace />
            ) : (
              <LoginPage
                onAuthenticate={handleAuthenticate}
              />
            )
          }
        />

        <Route
          path="/forgot-password"
          element={<RecoveryUnavailable />}
        />

        <Route
          path="/reset-password"
          element={<RecoveryUnavailable />}
        />

        <Route
          path="/unauthorized"
          element={<AccessDenied />}
        />

        {modules.map((module) => (
          <Route
            key={module.path}
            path={module.path}
            element={
              <ProtectedWorkspace
                user={user}
                onLogout={handleLogout}
              />
            }
          />
        ))}

        {import.meta.env.DEV && (
          <Route
            path="/__preview/:role/*"
            element={<DevelopmentPreview />}
          />
        )}

        <Route
          path="*"
          element={
            <Navigate to="/login" replace />
          }
        />

      </Routes>
    </BrowserRouter>
  )
}

export default App




