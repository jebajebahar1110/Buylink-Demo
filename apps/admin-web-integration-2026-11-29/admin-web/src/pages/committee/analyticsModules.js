export const analyticsModules = {

  '/purchasing-analytics': {
    title: 'Purchasing Analytics',
    description: 'Monitor cooperative purchasing activities and cycle performance.',
    singular: 'Purchasing Summary',
    metrics: [
      ['totalCycles', 'Purchasing Cycles'],
      ['completedCycles', 'Completed Cycles'],
      ['participatingShops', 'Participating Shops'],
      ['totalPurchaseValue', 'Total Purchase Value', 'currency'],
    ],
    columns: [
      ['cycleName', 'Purchasing Cycle'],
      ['shopCount', 'Participating Shops'],
      ['requestCount', 'Purchase Requests'],
      ['orderCount', 'Purchase Orders'],
      ['purchaseValue', 'Purchase Value (LKR)'],
      ['status', 'Status'],
    ],
    actions: [],
  },

  '/demand-analysis': {
    title: 'Demand Analysis',
    description: 'Analyse consolidated demand and shop participation across products.',
    singular: 'Demand Record',
    metrics: [
      ['totalProducts', 'Requested Products'],
      ['totalRequests', 'Purchase Requests'],
      ['participatingShops', 'Participating Shops'],
      ['moqMetProducts', 'Products Meeting MOQ'],
    ],
    columns: [
      ['cycleName', 'Purchasing Cycle'],
      ['productCode', 'Product Code'],
      ['productName', 'Product Name'],
      ['categoryName', 'Category'],
      ['shopCount', 'Participating Shops'],
      ['requestedQuantity', 'Requested Quantity'],
      ['consolidatedQuantity', 'Consolidated Quantity'],
      ['moqStatus', 'MOQ Status'],
    ],
    actions: [],
  },

  '/supplier-performance': {
    title: 'Supplier Performance',
    description: 'Monitor supplier fulfilment, delivery reliability and reported discrepancies.',
    singular: 'Supplier Performance Record',
    metrics: [
      ['activeSuppliers', 'Active Suppliers'],
      ['completedOrders', 'Completed Orders'],
      ['onTimeDeliveryRate', 'On-time Delivery Rate', 'percent'],
      ['reportedDiscrepancies', 'Reported Discrepancies'],
    ],
    columns: [
      ['supplierName', 'Supplier Name'],
      ['orderCount', 'Purchase Orders'],
      ['completedOrders', 'Completed Orders'],
      ['onTimeDeliveryRate', 'On-time Delivery'],
      ['fulfilmentRate', 'Fulfilment Rate'],
      ['discrepancyCount', 'Discrepancies'],
      ['status', 'Status'],
    ],
    actions: [],
  },

  '/savings': {
    title: 'Savings Analysis',
    description: 'Review verified purchasing savings achieved through cooperative purchasing.',
    singular: 'Savings Record',
    metrics: [
      ['referenceCost', 'Reference Cost', 'currency'],
      ['actualPurchaseCost', 'Actual Purchase Cost', 'currency'],
      ['totalSavings', 'Total Savings', 'currency'],
      ['savingsRate', 'Savings Rate', 'percent'],
    ],
    columns: [
      ['cycleName', 'Purchasing Cycle'],
      ['productName', 'Product'],
      ['quantity', 'Purchased Quantity'],
      ['referenceCost', 'Reference Cost (LKR)'],
      ['actualCost', 'Actual Cost (LKR)'],
      ['savingsAmount', 'Savings (LKR)'],
      ['savingsRate', 'Savings Rate'],
    ],
    actions: [],
  },

  '/audit': {
    title: 'Audit Logs',
    description: 'Monitor authorised system activities and maintain accountability.',
    singular: 'Audit Record',
    metrics: [],
    columns: [
      ['timestamp', 'Date and Time'],
      ['userName', 'User'],
      ['roleName', 'Role'],
      ['module', 'Module'],
      ['action', 'Action'],
      ['reference', 'Record Reference'],
      ['description', 'Activity Description'],
      ['status', 'Result'],
    ],
    actions: [],
  },

}
