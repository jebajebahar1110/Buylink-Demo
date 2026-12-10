import { modules, getModules } from './access.js'
import { hasRole, hasPermission } from './authSession.js'

const associationRoles = [
  'ASSOCIATION_ADMIN',
  'PURCHASING_OFFICER',
  'FINANCE_OFFICER',
  'ASSOCIATION_COMMITTEE',
]

const adminPermissions = {
  '/association': 'association.view',
  '/areas': 'areas.view',
  '/shops': 'shops.view',
  '/users': 'users.view',
  '/roles': 'roles.view',
}

export function hasWorkspaceAccess(user) {
  return Boolean(
    user?.accessScope?.associationId &&
    associationRoles.some(role => hasRole(user, role))
  )
}

export function canAccessLive(user, path) {
  if (!hasWorkspaceAccess(user)) return false

  const admin = hasRole(user, 'ASSOCIATION_ADMIN')
  const purchasing = hasRole(user, 'PURCHASING_OFFICER')
  const finance = hasRole(user, 'FINANCE_OFFICER')
  const committee = hasRole(user, 'ASSOCIATION_COMMITTEE')

  const permission = code => hasPermission(user, code)

  const canListCycles =
    purchasing ||
    permission('purchase_requests.view') ||
    permission('shop.requests.read')

  if (path === '/dashboard' || path === '/profile') {
    return true
  }

  if (Object.hasOwn(adminPermissions, path)) {
    return admin && permission(adminPermissions[path])
  }

  switch (path) {
    case '/product-approvals':
      return admin && permission('product_proposals.review')

    case '/products':
      return true

    case '/categories':
      return admin

    case '/suppliers':
      return admin || purchasing || finance || committee

    case '/supplier-applications':
      return admin

    case '/supplier-offers':
      return admin || purchasing || committee

    case '/settings':
      return admin && permission('settings.view')

    case '/audit':
      return admin || committee

    case '/purchasing-analytics':
    case '/demand-analysis':
      return (committee || purchasing) && permission('purchasing.summary.read')

    case '/cycles':
      return canListCycles

    case '/requests':
    case '/consolidation':
      return canListCycles && (purchasing || committee)

    case '/rfq':
      return purchasing && permission('rfq.view')

    case '/quotations':
    case '/selection':
      return purchasing &&
        permission('rfq.view') &&
        permission('quotations.view')

    case '/orders':
    case '/allocations':
      return purchasing && permission('purchase_orders.view')

    case '/discrepancies':
      return purchasing && permission('discrepancies.view')

    case '/deliveries':
      return purchasing && (
        permission('discrepancies.review') ||
        permission('supplier_delivery_proof.read') ||
        permission('supplier_invoice_eligibility.approve')
      )

    case '/shop-advances':
      return (finance || committee) && permission('shop_advances.view')

    case '/invoices':
      return finance && (
        permission('supplier_invoices.view') ||
        permission('reconciliation.view')
      )

    case '/payments':
      return finance && (
        permission('supplier_payments.manage') ||
        permission('supplier_payments.view') ||
        permission('shop_payments.view') ||
        permission('shop_payments.verify') ||
        permission('reconciliation.manage')
      )

    default:
      return false
  }
}

export function getLiveModules(user) {
  if (!hasWorkspaceAccess(user)) return []

  const preferred = getModules(user.role)

  const combined = [
    ...preferred,
    ...modules.filter(module =>
      !preferred.some(item => item.path === module.path)
    ),
  ]

  return combined.filter(
    module => canAccessLive(user, module.path)
  )
}
