import { listRfqs, isQuotationWindowOpen } from './rfqService.js';
import { listPurchaseOrders } from './purchaseOrderService.js';
import { portalGet, listSupplierNotifications } from './supplierPortal.js';
import { ApiError } from './apiClient.js';

export async function loadSupplierDashboard(options, organizationId) {
  async function recent(resource) {
    const page = await portalGet(resource, options, {limit:5});
    if (!Array.isArray(page?.items)) throw new ApiError('Invalid dashboard page.');
    return page.items;
  }
  const loaders = {
    rfqs: async () => (await listRfqs(options, organizationId))
      .filter(row => isQuotationWindowOpen(row))
      .sort((a,b) => Date.parse(a.responseDeadline)-Date.parse(b.responseDeadline)).slice(0,5),
    orders: async () => (await listPurchaseOrders(options, organizationId)).slice(0,5),
    deliveries: async () => {
      const batches = await recent('deliveries');
      const latest = batches[0];
      if (!latest) return {batches,latest:null};
      let progress;
      try {
        const detail = await portalGet('deliveries/' + encodeURIComponent(latest.id), options);
        if (String(detail?.batch?.id)!==String(latest.id) || !Array.isArray(detail.items) || !Array.isArray(detail.receipts)) {
          throw new ApiError('Invalid dashboard delivery details.');
        }
        progress = {items:detail.items,receipts:detail.receipts};
      } catch (error) {
        if (error.status===401) throw error;
        progress = {error};
      }
      return {batches,latest:progress};
    },
    invoices: () => recent('invoices'),
    notifications: () => listSupplierNotifications(options, {page:1,unread:'true'}),
  };
  const keys = Object.keys(loaders);
  if (options.signal?.aborted) throw new ApiError('Dashboard refresh cancelled.');
  const results = await Promise.all(keys.map(async key=>{
    try {
      return {status:'fulfilled',value:await loaders[key]()};
    } catch(reason) {
      if(reason.status===401)throw reason;
      return {status:'rejected',reason};
    }
  }));
  if (options.signal?.aborted) throw new ApiError('Dashboard refresh cancelled.');
  return Object.fromEntries(keys.map((key,index) => [key,results[index]]));
}
