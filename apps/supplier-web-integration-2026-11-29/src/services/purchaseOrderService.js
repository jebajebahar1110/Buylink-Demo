import { apiRequest, ApiError } from './apiClient.js';
import { portalGet } from './supplierPortal.js';

function recordId(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || (typeof value === 'number' && !Number.isSafeInteger(value))) {
    throw new ApiError('Invalid purchase order or allocation ID.');
  }
  return String(value);
}

export async function listPurchaseOrders(options, organizationId) {
  const rows = await apiRequest('/supplier/purchase-orders', options);
  if (!Array.isArray(rows)) throw new ApiError('Invalid purchase order response.');
  return rows.map(row => mapOrder(row, organizationId));
}

function mapOrder(row, organizationId) {
    if (recordId(row.supplier_organization_id) !== recordId(organizationId) || row.status !== 'ISSUED' || !Array.isArray(row.items)) {
      throw new ApiError('Unexpected purchase order scope or status.');
    }
    return {
      id: recordId(row.id), number: row.po_number, rfqNumber: row.rfq?.rfq_number, rfqId: row.rfq?.id,
      issuedDate: row.issued_at, deliveryDate: row.expected_delivery_date, status: row.status,
      total: row.total_goods_value, notes: row.remarks,
      acknowledgement: row.acknowledgement == null ? null : verifyAcknowledgement(row.acknowledgement),
      acknowledgementHistory: Array.isArray(row.acknowledgement_history)
        ? row.acknowledgement_history.filter(Boolean).map(verifyAcknowledgement)
        : (row.acknowledgement ? [verifyAcknowledgement(row.acknowledgement)] : []),
      products: row.items.map(item => ({
        id: recordId(item.id), name: item.product?.product_name ?? String(item.product_id),
        quantity: item.ordered_quantity, unit: item.unit?.unit_code, unitPrice: item.unit_price,
        total: item.line_total,
      })),
      allocations: row.items.flatMap(item => (item.allocations ?? []).filter(allocation => allocation.status === 'ACTIVE').map(allocation => ({
        id: recordId(allocation.id),
        shopId: recordId(allocation.shop_id),
        shopName: allocation.shop?.shop_name ?? null,
        shopCode: allocation.shop?.shop_code ?? null,
        quantity: allocation.allocated_quantity,
        name: item.product?.product_name ?? String(item.product_id),
        unit: item.unit?.unit_code,
      }))),
    };
}

export async function getPurchaseOrder(id, options, organizationId) {
  const data = await apiRequest('/supplier/purchase-orders/' + recordId(id), options);
  if (recordId(data?.id) !== recordId(id)) throw new ApiError('Unexpected purchase order identifier.');
  return mapOrder(data, organizationId);
}

function verifyAcknowledgement(receipt) {
  if (!receipt?.id || receipt.response_type !== 'ACKNOWLEDGEMENT' || receipt.response_status !== 'ACKNOWLEDGED' ||
      !Number.isFinite(Date.parse(receipt.responded_at))) {
    throw new ApiError('Acknowledgement could not be confirmed.');
  }
  recordId(receipt.id);
  return receipt;
}

export async function acknowledgePurchaseOrder(id, options) {
  const receipt = await apiRequest('/supplier/purchase-orders/' + recordId(id) + '/acknowledge', { ...options, method: 'POST' });
  return verifyAcknowledgement(receipt);
}

export async function acknowledgeAndRefreshPurchaseOrder(id, options, organizationId) {
  let receipt = null;
  try {
    receipt = await acknowledgePurchaseOrder(id, options);
  } catch (error) {
    if (options.signal?.aborted || (error.status >= 400 && error.status < 500 &&
        error.status !== 408 && error.status !== 409)) throw error;
  }
  if (options.signal?.aborted) return { receipt, order:null, refreshError:null };
  try {
    const order = await getPurchaseOrder(id, options, organizationId);
    return { receipt, order, refreshError:null };
  } catch (refreshError) {
    return { receipt, order:null, refreshError };
  }
}

export async function getDispatchHistory(order, options) {
  const ids = new Set();
  const cursors = new Set();
  let before;
  do {
    const page = await portalGet('deliveries', options, { search: order.number, before, limit: 50 });
    if (!Array.isArray(page?.items)) throw new ApiError('Invalid delivery history.');
    for (const row of page.items) {
      if (recordId(row.purchase_order_id) === order.id) ids.add(recordId(row.id));
    }
    before = page.next_cursor == null ? null : recordId(page.next_cursor);
    if (before && cursors.has(before)) throw new ApiError('Invalid delivery cursor.');
    cursors.add(before);
  } while (before);
  return Promise.all([...ids].map(async id => {
    const detail = await portalGet('deliveries/' + id, options);
    if (recordId(detail?.batch?.id) !== id || recordId(detail?.batch?.purchase_order_id) !== order.id ||
        !Array.isArray(detail.items) || !Array.isArray(detail.receipts)) throw new ApiError('Invalid delivery details.');
    for (const item of detail.items) {
      recordId(item.id);
      recordId(item.po_allocation_id);
      milliunits(item.quantity_dispatched);
    }
    for (const receipt of detail.receipts) {
      recordId(receipt.delivery_batch_item_id);
      milliunits(receipt.quantity_accepted);
    }
    return detail;
  }));
}

function milliunits(value) {
  const parts = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(String(value));
  if (!parts) throw new ApiError('Invalid delivery quantity.');
  return Number(parts[1]) * 1000 + Number((parts[2] || '').padEnd(3, '0'));
}

export function dispatchLimit(allocation, batchNumber, history) {
  const batch = history.find(detail => Number(detail.batch.batch_number) === batchNumber);
  if (batch && !['PLANNED', 'DISPATCHED'].includes(batch.batch.status)) return '0.000';
  const prior = history.flatMap(detail => detail.items
    .filter(item => recordId(item.po_allocation_id) === allocation.id)
    .map(item => ({ detail, item })));
  if (prior.length !== batchNumber - 1 ||
      (batchNumber === 2 && Number(prior[0].detail.batch.batch_number) !== 1)) return '0.000';
  const used = prior.reduce((sum, { detail, item }) => {
    const receipt = detail.receipts.find(row => recordId(row.delivery_batch_item_id) === recordId(item.id));
    return sum + milliunits(receipt?.quantity_accepted ?? item.quantity_dispatched);
  }, 0);
  return (Math.max(0, milliunits(allocation.quantity) - used) / 1000).toFixed(3);
}

export async function recordDispatch(order, batchNumber, quantities, options, history) {
  if (order.status !== 'ISSUED' || ![1, 2].includes(batchNumber)) throw new ApiError('Select a valid dispatch batch.', 400);
  const items = order.allocations.flatMap(allocation => {
    const value = String(quantities[allocation.id] ?? '').trim();
    if (!value) return [];
    const limit = history ? dispatchLimit(allocation, batchNumber, history) : allocation.quantity;
    if (!/^\d{1,9}(?:\.\d{1,3})?$/.test(value) || Number(value) <= 0 || Number(value) > Number(limit)) {
      throw new ApiError('Enter a positive dispatch quantity within the allocation.', 400);
    }
    return [{ po_allocation_id: allocation.id, quantity_dispatched: value }];
  });
  if (!items.length) throw new ApiError('Enter a quantity for at least one allocation.', 400);
  const data = await apiRequest('/supplier/purchase-orders/' + recordId(order.id) + '/delivery-batches', {
    ...options, method: 'POST', body: { batch_number: batchNumber, items },
  });
  const echoed = new Map(data?.items?.map(item => [String(item.po_allocation_id), Number(item.quantity_dispatched)]));
  if (data?.batch?.id == null || Number(data.batch.batch_number) !== batchNumber || echoed.size !== items.length ||
      items.some(item => echoed.get(item.po_allocation_id) !== Number(item.quantity_dispatched))) {
    throw new ApiError('Dispatch response could not be verified. Confirm its status before retrying.');
  }
  return data;
}
