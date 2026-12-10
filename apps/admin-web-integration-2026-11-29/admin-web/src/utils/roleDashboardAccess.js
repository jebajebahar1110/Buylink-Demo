import { hasPermission, hasRole } from './authSession.js'

export function resolveAuthorizedWidgets(user) {
  const isPurchasing = hasRole(user, 'PURCHASING_OFFICER')
  const isFinance = hasRole(user, 'FINANCE_OFFICER')
  const isCommittee = hasRole(user, 'ASSOCIATION_COMMITTEE')

  return {
    associationSummary: hasPermission(user, 'association.dashboard.read'),
    purchasingSummary:
      (isPurchasing || isCommittee) && hasPermission(user, 'purchasing.summary.read'),
    discrepancySummary:
      isPurchasing && hasPermission(user, 'discrepancies.view'),
    shopAdvancesSummary:
      isFinance && hasPermission(user, 'shop_advances.view'),
    financeHandoffsSummary:
      isFinance && hasPermission(user, 'supplier_invoices.verify'),
  }
}
