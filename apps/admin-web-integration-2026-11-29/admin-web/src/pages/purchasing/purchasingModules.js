export const purchasingModules = {
  '/cycles': {
    title: 'Purchasing Cycles',
    description: 'Create and monitor cooperative purchasing cycles.',
    singular: 'Purchasing Cycle',
    columns: [
      ['reference', 'Cycle Reference'],
      ['name', 'Cycle Name'],
      ['startDate', 'Start Date'],
      ['closingDate', 'Closing Date'],
      ['status', 'Status'],
    ],
    fields: [
      { key: 'name', label: 'Cycle Name', required: true },
      { key: 'startDate', label: 'Start Date', type: 'date', required: true },
      { key: 'closingDate', label: 'Closing Date', type: 'date', required: true },
      { key: 'description', label: 'Description' },
    ],
    create: true,
    actions: [
      ['open', 'Open Cycle'],
      ['close', 'Close Cycle'],
    ],
  },

  '/requests': {
    title: 'Purchase Requests',
    description: 'Review purchasing requests submitted by registered shops.',
    singular: 'Purchase Request',
    columns: [
      ['reference', 'Request Reference'],
      ['cycleName', 'Purchasing Cycle'],
      ['shopName', 'Shop Name'],
      ['submittedDate', 'Submitted Date'],
      ['itemCount', 'Total Items'],
      ['status', 'Status'],
    ],
    actions: [
      ['accept', 'Accept Request'],
      ['reject', 'Reject Request'],
    ],
  },

  '/consolidation': {
    title: 'Demand Consolidation',
    description: 'Consolidate accepted shop requirements and review minimum order quantities.',
    singular: 'Consolidated Demand',
    columns: [
      ['cycleName', 'Purchasing Cycle'],
      ['productCode', 'Product Code'],
      ['productName', 'Product Name'],
      ['shopCount', 'Participating Shops'],
      ['requestedQuantity', 'Total Demand'],
      ['minimumQuantity', 'MOQ'],
      ['moqStatus', 'MOQ Status'],
      ['status', 'Status'],
    ],
    actions: [
      ['confirm', 'Confirm Consolidation'],
    ],
  },

  '/rfq': {
    title: 'RFQ Management',
    description: 'Manage requests for quotations and invitations to approved suppliers.',
    singular: 'RFQ',
    columns: [
      ['reference', 'RFQ Reference'],
      ['cycleName', 'Purchasing Cycle'],
      ['createdDate', 'Created Date'],
      ['closingDate', 'Closing Date'],
      ['supplierCount', 'Invited Suppliers'],
      ['status', 'Status'],
    ],
    actions: [
      ['invite', 'Manage Invitations'],
      ['publish', 'Publish RFQ'],
      ['close', 'Close RFQ'],
    ],
  },

  '/quotations': {
    title: 'Quotation Comparison',
    description: 'Compare submitted supplier quotations without modifying supplier data.',
    singular: 'Quotation',
    columns: [
      ['reference', 'Quotation Reference'],
      ['rfqReference', 'RFQ Reference'],
      ['supplierName', 'Supplier Name'],
      ['productName', 'Product'],
      ['unitPrice', 'Unit Price'],
      ['quantity', 'Quantity'],
      ['totalAmount', 'Total Amount'],
      ['deliveryDate', 'Estimated Delivery'],
      ['validUntil', 'Valid Until'],
      ['status', 'Status'],
    ],
    actions: [],
  },

  '/selection': {
    title: 'Supplier Selection',
    description: 'Review eligible supplier quotations and record justified selection decisions.',
    singular: 'Supplier Selection',
    columns: [
      ['rfqReference', 'RFQ Reference'],
      ['quotationReference', 'Quotation Reference'],
      ['supplierName', 'Supplier'],
      ['totalAmount', 'Quoted Amount'],
      ['deliveryDate', 'Delivery Date'],
      ['justification', 'Selection Justification'],
      ['status', 'Status'],
    ],
    actions: [
      ['select', 'Select Supplier'],
    ],
    requireRemarks: true,
  },

  '/orders': {
    title: 'Purchase Orders',
    description: 'Review master purchase orders generated from approved supplier selections.',
    singular: 'Purchase Order',
    columns: [
      ['reference', 'PO Reference'],
      ['cycleName', 'Purchasing Cycle'],
      ['supplierName', 'Supplier Name'],
      ['orderDate', 'Order Date'],
      ['totalAmount', 'Total Amount'],
      ['deliveryDate', 'Expected Delivery'],
      ['status', 'Status'],
    ],
    actions: [
      ['confirm', 'Confirm Purchase Order'],
      ['issue', 'Issue Purchase Order'],
    ],
  },

  '/allocations': {
    title: 'Shop Allocations',
    description: 'Review and manage shop-wise product allocations.',
    singular: 'Shop Allocation',
    columns: [
      ['poReference', 'PO Reference'],
      ['shopName', 'Shop Name'],
      ['productName', 'Product Name'],
      ['requestedQuantity', 'Requested Quantity'],
      ['allocatedQuantity', 'Allocated Quantity'],
      ['status', 'Status'],
    ],
    quantityAction: true,
    actions: [
      ['allocate', 'Confirm Allocation'],
    ],
  },

  '/deliveries': {
    title: 'Delivery Monitoring',
    description: 'Monitor supplier deliveries and received product quantities.',
    singular: 'Delivery',
    columns: [
      ['reference', 'Delivery Reference'],
      ['poReference', 'PO Reference'],
      ['supplierName', 'Supplier'],
      ['expectedDate', 'Expected Date'],
      ['receivedDate', 'Received Date'],
      ['orderedQuantity', 'Ordered Quantity'],
      ['receivedQuantity', 'Received Quantity'],
      ['status', 'Status'],
    ],
    actions: [],
  },

  '/discrepancies': {
    title: 'Discrepancy Management',
    description: 'Review quantity differences, damaged products and delivery issues.',
    singular: 'Discrepancy',
    columns: [
      ['reference', 'Discrepancy Reference'],
      ['poReference', 'PO Reference'],
      ['supplierName', 'Supplier'],
      ['productName', 'Product'],
      ['issueType', 'Issue Type'],
      ['affectedQuantity', 'Affected Quantity'],
      ['reportedDate', 'Reported Date'],
      ['status', 'Status'],
    ],
    actions: [
      ['investigate', 'Record Investigation'],
      ['resolve', 'Record Resolution'],
    ],
    requireRemarks: true,
  },
}
