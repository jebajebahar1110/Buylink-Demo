import { OperationTable } from '../purchasing/PurchasingWorkspace'
import { financeModules } from './financeModules'
import { FinancialReconciliation, FinancialReportExport } from './FinanceTools'

const summaryCards = {
  '/shop-advances': [
    ['requiredAdvance', 'Required Advances'],
    ['paidAmount', 'Received Advances'],
    ['balanceAmount', 'Outstanding Advances'],
  ],
  '/supplier-advances': [
    ['requiredAdvance', 'Required Advances'],
    ['paidAmount', 'Paid Advances'],
    ['balanceAmount', 'Outstanding Advances'],
  ],
  '/invoices': [
    ['invoiceAmount', 'Invoice Total'],
    ['verifiedAmount', 'Verified Amount'],
    ['adjustmentAmount', 'Adjustments'],
  ],
  '/payments': [
    ['verifiedAmount', 'Verified Amount'],
    ['paidAmount', 'Total Paid'],
    ['balanceAmount', 'Outstanding Balance'],
  ],
  '/adjustments': [
    ['adjustmentTotal', 'Total Adjustments'],
    ['approvedTotal', 'Confirmed Adjustments'],
    ['pendingTotal', 'Pending Adjustments'],
  ],
  '/reports': [
    ['shopAdvances', 'Shop Advances'],
    ['supplierPayments', 'Supplier Payments'],
    ['outstandingBalance', 'Outstanding Balance'],
  ],
}

function FinanceWorkspace({
  path,
  summary = null,
  currency = 'LKR',
  canManage = false,
  ...props
}) {
  const config = financeModules[path]

  if (!config) {
    return (
      <div className="management-card">
        Finance module unavailable.
      </div>
    )
  }

  function formatAmount(value) {
    if (
      value === null ||
      value === undefined ||
      value === '' ||
      !Number.isFinite(Number(value))
    ) {
      return 'Not available'
    }

    return new Intl.NumberFormat('en-LK', {
      style: 'currency',
      currency,
    }).format(Number(value))
  }

  return (
    <div className="finance-workspace">

      <div className="finance-summary-grid">
        {(summaryCards[path] || []).map(([key, label]) => (
          <section className="finance-summary-card" key={key}>
            <span className="finance-summary-label">{label}</span>

            <strong className="finance-summary-value">
              {formatAmount(summary?.[key])}
            </strong>

            <small>Association financial records</small>
          </section>
        ))}
      </div>

      {path === '/shop-advances' && (
        <div className="readonly-notice">
          Shop advances follow the association's approved
          advance policy. Required amounts are supplied
          by the backend.
        </div>
      )}

      <OperationTable
        key={path}
        {...props}
        config={config}
        canManage={canManage && config.actions.length > 0}
      />

      {path === '/payments' && props.role === 'finance' && (
        <FinancialReconciliation
          records={props.records}
        />
      )}

      {path === '/reports' && props.role === 'finance' && (
        <FinancialReportExport
          records={props.records}
          columns={config.columns}
          loading={props.loading}
          loadError={props.loadError}
        />
      )}

      <div className="finance-security-note">
        Financial records and payment status must be
        validated by the backend. Transactions are not
        completed without server confirmation.
      </div>

    </div>
  )
}

export default FinanceWorkspace

