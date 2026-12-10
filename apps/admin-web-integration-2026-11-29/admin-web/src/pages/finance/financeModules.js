export const financeModules = {

  '/shop-advances': {
    title: 'Shop Advance Payments',
    description: 'Review required shop advances and recorded advance payments.',
    singular: 'Shop Advance',
    columns: [
      ['reference', 'Advance Reference'],
      ['shopName', 'Shop Name'],
      ['cycleName', 'Purchasing Cycle'],
      ['orderAmount', 'Order Amount'],
      ['requiredAdvance', 'Required Advance'],
      ['paidAmount', 'Paid Amount'],
      ['balanceAmount', 'Outstanding Balance'],
      ['paymentDate', 'Payment Date'],
      ['status', 'Status'],
    ],
    actions: [
      ['record_payment', 'Record Advance Payment'],
      ['verify_payment', 'Verify Advance Payment'],
    ],
    amountActions: ['record_payment'],
  },

  '/supplier-advances': {
    title: 'Supplier Advance Payments',
    description: 'Manage authorised advance payments against supplier purchase orders.',
    singular: 'Supplier Advance',
    columns: [
      ['reference', 'Advance Reference'],
      ['supplierName', 'Supplier Name'],
      ['poReference', 'Purchase Order'],
      ['orderAmount', 'Order Amount'],
      ['requiredAdvance', 'Required Advance'],
      ['paidAmount', 'Paid Amount'],
      ['balanceAmount', 'Outstanding Balance'],
      ['paymentDate', 'Payment Date'],
      ['status', 'Status'],
    ],
    actions: [
      ['record_payment', 'Record Supplier Advance'],
      ['verify_payment', 'Verify Advance Payment'],
    ],
    amountActions: ['record_payment'],
  },

  '/invoices': {
    title: 'Invoice Verification',
    description: 'Verify supplier invoices against purchase orders, deliveries and approved adjustments.',
    singular: 'Supplier Invoice',
    columns: [
      ['invoiceNumber', 'Invoice Number'],
      ['supplierName', 'Supplier'],
      ['poReference', 'Purchase Order'],
      ['invoiceDate', 'Invoice Date'],
      ['orderAmount', 'PO Amount'],
      ['invoiceAmount', 'Invoice Amount'],
      ['adjustmentAmount', 'Adjustments'],
      ['verifiedAmount', 'Verified Amount'],
      ['status', 'Status'],
    ],
    actions: [
      ['verify', 'Verify Invoice'],
      ['reject', 'Reject Invoice'],
      ['request_correction', 'Request Correction'],
    ],
    requireRemarks: true,
  },

  '/payments': {
    title: 'Supplier Payments',
    description: 'Review supplier balances and record authorised payments.',
    singular: 'Supplier Payment',
    columns: [
      ['reference', 'Payment Reference'],
      ['supplierName', 'Supplier Name'],
      ['invoiceNumber', 'Invoice Number'],
      ['verifiedAmount', 'Verified Amount'],
      ['advanceAmount', 'Advance Paid'],
      ['paidAmount', 'Total Paid'],
      ['balanceAmount', 'Outstanding Balance'],
      ['paymentDate', 'Payment Date'],
      ['status', 'Status'],
    ],
    actions: [
      ['record_payment', 'Record Payment'],
      ['verify_payment', 'Verify Payment'],
    ],
    amountActions: ['record_payment'],
  },

  '/adjustments': {
    title: 'Financial Adjustments',
    description: 'Review financial adjustments arising from delivery discrepancies and invoice differences.',
    singular: 'Financial Adjustment',
    columns: [
      ['reference', 'Adjustment Reference'],
      ['discrepancyReference', 'Discrepancy Reference'],
      ['supplierName', 'Supplier'],
      ['invoiceNumber', 'Invoice Number'],
      ['adjustmentType', 'Adjustment Type'],
      ['adjustmentAmount', 'Adjustment Amount'],
      ['reason', 'Reason'],
      ['createdDate', 'Created Date'],
      ['status', 'Status'],
    ],
    actions: [
      ['review', 'Review Adjustment'],
      ['confirm', 'Confirm Adjustment'],
      ['reject', 'Reject Adjustment'],
    ],
    requireRemarks: true,
  },

  '/reports': {
    title: 'Financial Reports',
    description: 'Review cooperative purchasing financial summaries and outstanding balances.',
    singular: 'Financial Report',
    columns: [
      ['reference', 'Report Reference'],
      ['cycleName', 'Purchasing Cycle'],
      ['period', 'Reporting Period'],
      ['shopAdvances', 'Shop Advances'],
      ['supplierAdvances', 'Supplier Advances'],
      ['invoiceTotal', 'Verified Invoices'],
      ['paymentTotal', 'Supplier Payments'],
      ['adjustmentTotal', 'Adjustments'],
      ['outstandingBalance', 'Outstanding Balance'],
      ['status', 'Status'],
    ],
    actions: [],
  },

}
