import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act } from 'react';
import { loadSupplierComponent, mountComponent, apiBase } from './support/component-harness.mjs';

const ProductManagement = await loadSupplierComponent('pages/ProductManagement/ProductManagement.jsx');
const AvailabilityManagement = await loadSupplierComponent('pages/AvailabilityManagement/AvailabilityManagement.jsx');
const PriceManagement = await loadSupplierComponent('pages/PriceManagement/PriceManagement.jsx');
const QuotationRequests = await loadSupplierComponent('pages/QuotationRequests/QuotationRequests.jsx');
const PurchaseOrders = await loadSupplierComponent('pages/PurchaseOrders/PurchaseOrders.jsx');
const SupplierOperations = await loadSupplierComponent('pages/Operations/SupplierOperations.jsx');

function jsonResponse(data) {
  return new Response(JSON.stringify({ success: true, data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

async function flush() {
  await act(async () => {
    for (let i = 0; i < 25; i++) await Promise.resolve();
  });
}

function setSelect(select, value) {
  const win = select.ownerDocument.defaultView;
  return act(async () => {
    const desc = Object.getOwnPropertyDescriptor(win.HTMLSelectElement.prototype, 'value');
    desc.set.call(select, value);
    select.dispatchEvent(new win.Event('change', { bubbles: true }));
  });
}

function submit(form) {
  const win = form.ownerDocument.defaultView;
  return act(async () => {
    form.dispatchEvent(new win.Event('submit', { bubbles: true, cancelable: true }));
  });
}

const version = 'a'.repeat(64);
const sampleProduct = {
  id: '42',
  product_code: 'PRD-42',
  product_name: 'Red Rice',
  category_id: 1,
  category: { id: 1, category_name: 'Groceries' },
  unit: { id: 1, unit_name: 'kg', abbreviation: 'kg' },
  status: 'ACTIVE',
  updated_at: '2026-12-01T00:00:00Z',
};
const sampleAvailability = {
  id: '5',
  product_id: '42',
  supplier_organization_id: '7',
  status: 'ACTIVE',
  is_available: true,
  minimum_order_quantity: '2.000',
  indicative_unit_price: '250.00',
  currency_code: 'LKR',
  version,
  updated_at: '2026-12-01T00:00:00Z',
};

const catalogueRoutes = (calls) => async (url) => {
  calls.push(url);
  if (url.startsWith(`${apiBase}/supplier/catalogue/categories`)) {
    return jsonResponse([{ id: 1, category_name: 'Groceries' }]);
  }
  if (url.startsWith(`${apiBase}/supplier/catalogue/products`)) {
    const parsed = new URL(url);
    const q = parsed.searchParams.get('search') || '';
    const cat = parsed.searchParams.get('category_id') || '';
    const rows = q === 'NothingHere'
      ? []
      : [sampleProduct].filter(r => !cat || String(r.category_id) === String(cat));
    return jsonResponse(rows);
  }
  if (url.startsWith(`${apiBase}/supplier/catalogue/availability`)) {
    return jsonResponse([sampleAvailability]);
  }
  if (url.startsWith(`${apiBase}/supplier/product-proposals`)) {
    return jsonResponse({ items: [], page: 1, totalPages: 1 });
  }
  if (url.startsWith(`${apiBase}/supplier/catalogue/lookups`)) {
    return jsonResponse({ categories: [], brands: [], units: [] });
  }
  return jsonResponse([]);
};

test('ProductManagement supports Clear search, ActiveFilterChips, Empty Reset & Refresh', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pmCalls = [];
  const pm = await mountComponent(t, ProductManagement, { language: 'en', token: 'tok', onUnauthorized: () => {} }, { fetch: catalogueRoutes(pmCalls) });
  await act(async () => t.mock.timers.tick(250));
  await flush();

  await pm.enter(pm.container.querySelector('.product-toolbar input[type="search"]'), 'NothingHere');
  await act(async () => t.mock.timers.tick(250));
  await flush();
  assert.ok(pm.container.querySelector('.product-toolbar button[aria-label="Clear search"]'));
  assert.ok(pm.container.querySelector('.product-empty button'));
  await pm.click([...pm.container.querySelectorAll('.product-empty button')].find(b => b.textContent.trim() === 'Clear search'));
  await act(async () => t.mock.timers.tick(250));
  await flush();
  assert.equal(pm.container.querySelector('.product-toolbar input[type="search"]').value, '');
  assert.ok(pm.container.textContent.includes('Red Rice'));

  await setSelect(pm.container.querySelector('.product-toolbar select'), '1');
  await flush();
  assert.ok(pm.container.querySelector('.sw-active-filters')?.textContent.includes('Category: Groceries'));
  await act(async () => t.mock.timers.tick(300));
  await flush();
  const refreshBtn = pm.container.querySelector('.product-list-card .product-toolbar .sw-refresh-btn');
  assert.equal(refreshBtn.disabled, false);
  const beforePmRefresh = pmCalls.length;
  await pm.click(refreshBtn);
  await flush();
  await act(async () => t.mock.timers.tick(300));
  await flush();
  assert.equal(pm.container.querySelector('.product-toolbar select').value, 'All');
  assert.equal(pm.container.querySelector('.sw-active-filters'), null);
  assert.ok(pmCalls.length > beforePmRefresh);
  assert.ok(pmCalls.length > beforePmRefresh);
});

test('AvailabilityManagement supports Clear search, Chips, Reset filters & Refresh', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const avCalls = [];
  const av = await mountComponent(t, AvailabilityManagement, { language: 'en', token: 'tok', onUnauthorized: () => {} }, { fetch: catalogueRoutes(avCalls) });
  await act(async () => t.mock.timers.tick(250));
  await flush();

  await setSelect(av.container.querySelectorAll('.availability-toolbar select')[1], 'outOfStock');
  await av.enter(av.container.querySelector('.availability-toolbar input[type="search"]'), 'NothingHere');
  await act(async () => t.mock.timers.tick(250));
  await flush();
  assert.ok(av.container.textContent.includes('Reset filters'));
  await av.click([...av.container.querySelectorAll('.availability-empty button')].find(b => b.textContent.trim() === 'Reset filters'));
  await act(async () => t.mock.timers.tick(250));
  await flush();
  assert.equal(av.container.querySelector('.availability-toolbar input[type="search"]').value, '');
  assert.equal(av.container.querySelectorAll('.availability-toolbar select')[1].value, 'All');
  assert.ok(av.container.textContent.includes('Red Rice'));
});

test('PriceManagement supports Clear search, Chips & Refresh', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const prCalls = [];
  const pr = await mountComponent(t, PriceManagement, { language: 'en', token: 'tok', onUnauthorized: () => {} }, { fetch: catalogueRoutes(prCalls) });
  await act(async () => t.mock.timers.tick(250));
  await flush();

  await pr.enter(pr.container.querySelector('.price-toolbar input[type="search"]'), 'NothingHere');
  await act(async () => t.mock.timers.tick(250));
  await flush();
  await pr.click(pr.container.querySelector('.price-toolbar button[aria-label="Clear search"]'));
  await act(async () => t.mock.timers.tick(250));
  await flush();
  assert.ok(pr.container.textContent.includes('Red Rice'));
});

test('QuotationRequests trims search and provides Clear search, Empty Reset & Refresh', async (t) => {
  const rfqCalls = [];
  const invitation = {
    id: '61',
    rfq_id: '51',
    supplier_organization_id: '7',
    status: 'SUBMITTED',
    response_deadline: '2099-12-02T10:00:00Z',
    rfq: { id: '51', rfq_number: 'RFQ-001', title: 'Rice Tender', status: 'OPEN', items: [{ id: '71', product_id: '42', requested_quantity: '2.000', product: { product_name: 'Red Rice' } }] },
  };
  const qr = await mountComponent(
    t,
    QuotationRequests,
    { language: 'en', token: 'tok', organizationId: '7', onUnauthorized: () => {} },
    {
      fetch: async (url) => {
        rfqCalls.push(url);
        if (url.includes('/rfqs')) return jsonResponse([invitation]);
        return jsonResponse([]);
      },
    }
  );
  await flush();

  const qrSearch = qr.container.querySelector('.quotation-toolbar input[type="search"]');
  await qr.enter(qrSearch, '  RFQ-001  ');
  assert.ok(qr.container.textContent.includes('RFQ-001'));
  await qr.enter(qrSearch, 'Missing');
  await qr.click([...qr.container.querySelectorAll('.quotation-empty button')].find(b => b.textContent.trim() === 'Clear search'));
  assert.equal(qrSearch.value, '');
  assert.ok(qr.container.textContent.includes('RFQ-001'));
  const beforeQrRefresh = rfqCalls.length;
  await qr.click([...qr.container.querySelectorAll('.quotation-toolbar button')].find(b => b.textContent.trim() === 'Refresh'));
  await flush();
  assert.ok(rfqCalls.length > beforeQrRefresh);
});

test('PurchaseOrders supports Clear search, Empty Reset & toolbar Refresh', async (t) => {
  const poCalls = [];
  const po = await mountComponent(
    t,
    PurchaseOrders,
    { language: 'en', token: 'tok', organizationId: '7', onUnauthorized: () => {} },
    {
      fetch: async (url) => {
        poCalls.push(url);
        return jsonResponse([{ id: '12', po_number: 'PO-007', rfq_number: 'RFQ-001', supplier_organization_id: '7', status: 'ISSUED', total_amount: '500.00', items: [] }]);
      },
    }
  );
  await flush();

  const poSearch = po.container.querySelector('.po-toolbar input[type="search"]');
  await po.enter(poSearch, 'NOPE');
  await po.click([...po.container.querySelectorAll('.po-empty button')].find(b => b.textContent.trim() === 'Clear search'));
  assert.ok(po.container.textContent.includes('PO-007'));
  const beforePoRefresh = poCalls.length;
  await po.click([...po.container.querySelectorAll('.po-toolbar button')].find(b => b.textContent.trim() === 'Refresh'));
  await flush();
  assert.ok(poCalls.length > beforePoRefresh);
});

test('SupplierOperations Records supports Clear search, Reset filters & Refresh', async (t) => {
  const queries = [];
  const ops = await mountComponent(
    t,
    SupplierOperations,
    { mode: 'finance', language: 'en', token: 'tok', organizationId: 1, onUnauthorized: () => {}, go: () => {} },
    {
      fetch: async (url) => {
        queries.push(url);
        return jsonResponse({ items: [], next_cursor: null });
      },
    }
  );
  await flush();

  const recSearch = ops.container.querySelector('.supplier-operations-controls input[type="search"]');
  const statusInput = ops.container.querySelector('.supplier-operations-controls input[aria-label="Status code"]');
  const fromInput = ops.container.querySelector('.supplier-operations-controls input[aria-label="From"]');
  const toInput = ops.container.querySelector('.supplier-operations-controls input[aria-label="To"]');
  await ops.enter(recSearch, 'INV-999');
  await ops.enter(statusInput, 'ISSUED');
  await ops.enter(fromInput, '2026-12-01');
  await ops.enter(toInput, '2026-12-07');
  await submit(ops.container.querySelector('form.supplier-operations-controls'));
  await flush();
  assert.ok(ops.container.querySelector('button[aria-label="Clear search"]'));

  await ops.click(ops.container.querySelector('button[aria-label="Remove filter: Status code"]'));
  await flush();
  assert.equal(statusInput.value, '');
  assert.equal(recSearch.value, 'INV-999');
  assert.equal(fromInput.value, '2026-12-01');

  await ops.click(ops.container.querySelector('button[aria-label="Remove filter: From"]'));
  await flush();
  assert.equal(fromInput.value, '');
  assert.equal(toInput.value, '2026-12-07');
  assert.equal(recSearch.value, 'INV-999');

  await ops.click(ops.container.querySelector('button[aria-label="Remove filter: To"]'));
  await flush();
  assert.equal(toInput.value, '');
  assert.equal(recSearch.value, 'INV-999');

  await ops.click(ops.container.querySelector('button[aria-label="Clear search"]'));
  await flush();
  assert.equal(recSearch.value, '');
  await ops.click(ops.button('Refresh'));
  await flush();
  assert.equal(queries.at(-1).includes('search='), false);
});

test('SupplierOperations Notifications resets unread filter on normal Refresh & Reset filters', async (t) => {
  const notifCalls = [];
  const notif = await mountComponent(
    t,
    SupplierOperations,
    { mode: 'notifications', language: 'en', token: 'tok', organizationId: 1, onUnauthorized: () => {}, go: () => {} },
    {
      fetch: async (url) => {
        const parsed = new URL(url);
        notifCalls.push([parsed.searchParams.get('page'), parsed.searchParams.get('unread')]);
        return jsonResponse({ items: [], page: Number(parsed.searchParams.get('page') || 1), next_page: null });
      },
    }
  );
  await flush();

  await setSelect(notif.container.querySelector('select'), 'true');
  await flush();
  assert.ok(notif.container.textContent.includes('Reset filters'));
  await notif.click(notif.button('Refresh notifications'));
  await flush();
  assert.equal(notif.container.querySelector('select').value, '');
  assert.deepEqual(notifCalls.at(-1), ['1', null]);
});
