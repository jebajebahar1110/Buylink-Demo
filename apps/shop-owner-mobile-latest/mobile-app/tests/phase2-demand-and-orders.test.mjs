import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire, registerHooks } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(mobileRoot, '../..');
const ts = require(path.join(mobileRoot, 'node_modules/typescript/lib/typescript.js'));
const { JSDOM } = require(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/jsdom'));

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'http://localhost/',
});
globalThis.window = dom.window;
globalThis.document = dom.window.document;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
Reflect.set(globalThis, 'require', () => 1);

const rnShimUrl = 'data:text/javascript,' + encodeURIComponent(`
  import React from 'react';
  const mapProps = ({ onPress, style, contentContainerStyle, placeholderTextColor, showsVerticalScrollIndicator, refreshControl, keyboardType, multiline, maxLength, ...rest }) => {
    const out = { ...rest };
    if (typeof onPress === 'function') out.onClick = onPress;
    return out;
  };
  export const SafeAreaView = (p) => React.createElement('div', mapProps(p));
  export const ScrollView = ({ refreshControl, ...p }) => React.createElement('div', mapProps(p), refreshControl, p.children);
  export const View = (p) => React.createElement('div', mapProps(p));
  export const Text = (p) => React.createElement('span', mapProps(p));
  export const RefreshControl = ({ onRefresh }) => React.createElement('button', { type: 'button', onClick: onRefresh }, 'Refresh');
  export const StatusBar = () => null;
  export const TouchableOpacity = ({ disabled, ...p }) => React.createElement('button', { type: 'button', disabled: Boolean(disabled), ...mapProps(p) });
  export const TextInput = ({ onChangeText, value, placeholder, ...p }) => React.createElement('input', {
    placeholder,
    value: value ?? '',
    onChange: (e) => onChangeText && onChangeText(e.target.value),
    ...mapProps(p),
  });
  export const ActivityIndicator = () => React.createElement('div', { 'aria-busy': 'true' });
  export const StyleSheet = { create: (s) => s };
  export const Alert = { alert: () => {} };
`);

const reactPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react/index.js')).href;
const reactDomClientPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react-dom/client.js')).href;

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') return { url: rnShimUrl, shortCircuit: true };
    if (specifier === 'react') return { url: reactPath, shortCircuit: true };
    if (specifier === 'react-dom/client') return { url: reactDomClientPath, shortCircuit: true };
    if (specifier === './apiClient' && /\/(purchasingService|orderService)\.ts$/.test(context.parentURL ?? '')) {
      return {
        url: 'data:text/javascript,export const ApiClient = { get: async () => ({ data: null }), post: async () => ({ data: null }), put: async () => ({ data: null }) };',
        shortCircuit: true,
      };
    }
    if (specifier.endsWith('.png')) return { url: 'data:text/javascript,export default 1;', shortCircuit: true };
    if (context.parentURL?.startsWith(pathToFileURL(mobileRoot).href) && specifier.startsWith('.')) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      for (const ext of ['', '.tsx', '.ts', '.js']) {
        const candidate = path.resolve(parentDir, specifier + ext);
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return { url: pathToFileURL(candidate).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith(pathToFileURL(mobileRoot).href) && (url.endsWith('.tsx') || url.endsWith('.ts'))) {
      const source = fs.readFileSync(fileURLToPath(url), 'utf8');
      const compiled = ts.transpileModule(source, {
        fileName: fileURLToPath(url),
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.React,
          esModuleInterop: true,
        },
      });
      return { format: 'module', shortCircuit: true, source: compiled.outputText };
    }
    return nextLoad(url, context);
  },
});

const React = (await import('react')).default;
globalThis.React = React;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { translations } = await import('../src/localization/translations.ts');
const { PurchasingService } = await import('../src/services/purchasingService.ts');
const { OrderService } = await import('../src/services/orderService.ts');
const { default: SubmissionConfirmationScreen } = await import('../src/screens/purchasing/SubmissionConfirmationScreen.tsx');
const { default: ReviewRequestScreen } = await import('../src/screens/purchasing/ReviewRequestScreen.tsx');
const { default: SelectQuantitiesScreen } = await import('../src/screens/purchasing/SelectQuantitiesScreen.tsx');
const { default: RequestDetailsScreen } = await import('../src/screens/purchasing/RequestDetailsScreen.tsx');
const { default: ConsolidatedDemandScreen } = await import('../src/screens/purchasing/ConsolidatedDemandScreen.tsx');
const { default: MoqStatusScreen } = await import('../src/screens/purchasing/MoqStatusScreen.tsx');
const { default: PurchaseOrderDetailsScreen } = await import('../src/screens/orders/PurchaseOrderDetailsScreen.tsx');

test('PurchasingService & OrderService map real units, approval breakdown, change requests, and acknowledgement status', () => {
  const uiReq = PurchasingService.adaptRequestToUi({
    id: 42,
    purchasing_cycle_id: 9,
    shop_id: 17,
    status: 'APPROVED',
    submitted_at: '2026-12-07T08:00:00Z',
    remarks: 'Deliver mornings',
    items: [{
      id: 101,
      purchase_request_id: 42,
      product_id: 5,
      requested_quantity: 12.5,
      approved_quantity: 10,
      item_status: 'PARTIALLY_APPROVED',
      remarks: 'Partial MOQ cap',
      created_at: '2026-12-07T08:00:00Z',
      updated_at: '2026-12-07T08:30:00Z',
      product: { id: 5, product_code: 'RICE-5', product_name: 'Red Rice', unit: { id: 2, unit_code: 'KG', unit_name: 'Kilogram', abbreviation: 'kg' } },
    }],
  }, 'Dec Cycle');

  assert.equal(uiReq.notes, 'Deliver mornings');
  assert.equal(uiReq.items[0].unitCode, 'kg');
  assert.equal(uiReq.items[0].approvedQuantity, 10);
  assert.equal(uiReq.items[0].itemStatus, 'PARTIALLY_APPROVED');

  const uiOrder = OrderService.adaptOrderToUi({
    id: 77,
    po_number: 'PO-77',
    supplier_organization_id: 4,
    rfq_id: 11,
    status: 'ISSUED',
    expected_delivery_date: '2026-12-15',
    issued_at: '2026-12-07T09:00:00Z',
    created_at: '2026-12-07T08:00:00Z',
    acknowledgement: { id: 1, response_type: 'ACKNOWLEDGEMENT', response_status: 'ACKNOWLEDGED', responded_at: '2026-12-07T09:10:00Z' },
    supplierOrganization: { id: 4, supplier_code: 'SUP-4', organization_name: 'Lanka Millers', status: 'APPROVED' },
    items: [{
      id: 201,
      purchase_order_id: 77,
      product_id: 5,
      unit_price: '240.00',
      product: { id: 5, product_code: 'RICE-5', product_name: 'Red Rice' },
      unit: { id: 2, unit_code: 'KG', unit_name: 'Kilogram', abbreviation: 'kg' },
      allocations: [{ id: 301, po_item_id: 201, shop_id: 17, allocated_quantity: '10.000', unit_price: '240.00', allocated_goods_value: '2400.00', status: 'ACTIVE' }],
    }],
  });

  assert.equal(uiOrder.acknowledgementStatus, 'ACKNOWLEDGED');
  assert.equal(uiOrder.expectedDeliveryDate, '2026-12-15');
  assert.equal(uiOrder.allocations[0].unitCode, 'kg');
  assert.equal(uiOrder.allocations[0].goodsValue, 2400);
});

test('request adapter rejects missing or invalid quantities instead of inventing one unit', () => {
  const request = { id: 42, purchasing_cycle_id: 9, shop_id: 17, status: 'DRAFT',
    items: [{ id: 1, product_id: 5, requested_quantity: '0.001' }] };
  assert.equal(PurchasingService.adaptRequestToUi(request).items[0].quantity, 0.001);
  for (const value of [undefined, null, '', ' ', 'invalid', NaN, Infinity, 0, -1]) {
    request.items[0].requested_quantity = value;
    assert.throws(() => PurchasingService.adaptRequestToUi(request), /quantity.*invalid/i);
  }
});

test('quantity entry preserves intermediate decimals and blocks invalid or excess-scale input', async t => {
  const container = document.getElementById('root');
  const root = createRoot(container);
  t.after(async () => { await act(async () => root.unmount()); });
  let selected;
  let nextCount = 0;
  function Harness() {
    const [quantities, setQuantities] = React.useState({ 5: 1 });
    selected = quantities;
    return React.createElement(SelectQuantitiesScreen, {
      t: translations.en, styles: new Proxy({}, { get: () => ({}) }),
      purchasingCycleList: [{ id: 9, name: 'Cycle' }],
      cycleProductList: [{ id: 5, name: 'Rice', price: 0, moq: 1, image: 'rice', unitCode: 'kg' }],
      selectedCycle: 9, selectedCycleProductIds: [5], productQuantities: quantities,
      setProductQuantities: setQuantities, onBack: () => {}, onNext: () => { nextCount++; },
      bottomNavigation: null,
    });
  }
  await act(async () => root.render(React.createElement(Harness)));
  const input = container.querySelector('input');
  assert.ok(input);
  const review = [...container.querySelectorAll('button')].find(b => b.textContent.includes(translations.en.pur005));
  assert.ok(review);
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const type = async value => {
    await act(async () => {
      setValue.call(input, value);
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
  };
  await type('0');
  assert.equal(input.value, '0');
  assert.equal(selected[5], 0);
  assert.equal(review.disabled, true);
  await type('0.');
  assert.equal(input.value, '0.');
  assert.equal(review.disabled, true);
  await type('0.5');
  assert.equal(input.value, '0.5');
  assert.equal(selected[5], 0.5);
  assert.equal(review.disabled, false);
  await act(async () => review.click());
  assert.equal(nextCount, 1);
  await type('0.001');
  assert.equal(selected[5], 0.001);
  assert.equal(review.disabled, false);
  const minusBtn = [...container.querySelectorAll('button')].find(b => b.textContent.trim() === '−');
  assert.ok(minusBtn);
  await act(async () => minusBtn.click());
  assert.equal(selected[5], 0.001);
  for (const invalid of ['', '0', '-1', '0.0001', '1.2345']) {
    await type(invalid);
    assert.equal(selected[5], 0, invalid);
    assert.equal(review.disabled, true, invalid);
  }
});

test('Phase 2 mobile UI renders submission confirmation, Save as Draft, Edit/Cancel/Change, no Quotation stub, and real PO units', async t => {
  t.after(() => hooks.deregister?.());
  const container = document.getElementById('root');
  const root = createRoot(container);

  const stylesProxy = new Proxy({}, { get: () => ({}) });

  // 1. SubmissionConfirmationScreen
  await act(async () => {
    root.render(React.createElement(SubmissionConfirmationScreen, {
      t: translations.en,
      styles: stylesProxy,
      submittedRequestRef: 'REQ-42',
      submittedCycleName: 'Dec Cycle',
      onRequests: () => {},
      onDashboard: () => {},
    }));
  });
  assert.doesNotMatch(container.textContent, /No request submitted/);
  assert.match(container.textContent, /Purchase Request Submitted/);
  assert.match(container.textContent, /REQ-42 · Dec Cycle/);

  // 2. ReviewRequestScreen wires Save as Draft and decimal units
  let draftSaved = false;
  await act(async () => {
    root.render(React.createElement(ReviewRequestScreen, {
      t: translations.en,
      styles: stylesProxy,
      purchasingCycleList: [{ id: 9, name: 'Dec Cycle', startDate: 'Dec 1', endDate: 'Dec 10', fullDate: 'Dec 1 - Dec 10', active: true, status: 'OPEN' }],
      cycleProductList: [{ id: 5, name: 'Red Rice', price: 0, moq: 1, image: '🌾', unitCode: 'kg' }],
      selectedCycleProductIds: [5],
      productQuantities: { 5: 2.5 },
      selectedCycle: 9,
      requestNotes: 'Need soon',
      setRequestNotes: () => {},
      onBack: () => {},
      renderBottomNavigation: () => null,
      onSaveDraft: () => { draftSaved = true; },
      onSubmitRequest: () => {},
    }));
  });
  assert.match(container.textContent, /2\.5 kg/);
  const saveDraftBtn = [...container.querySelectorAll('button')].find(b => b.textContent.includes('Save as Draft'));
  assert.ok(saveDraftBtn);
  await act(async () => saveDraftBtn.click());
  assert.equal(draftSaved, true);

  // 3. RequestDetailsScreen exposes Edit & Cancel when DRAFT and open, plus history
  await act(async () => {
    root.render(React.createElement(RequestDetailsScreen, {
      t: translations.en,
      styles: stylesProxy,
      myRequests: [{
        id: 42, reference: 'REQ-42', cycleId: 9, cycleName: 'Dec Cycle', createdAt: 'Dec 7',
        status: 'Draft', backendStatus: 'DRAFT', notes: 'Test',
        items: [{ id: 1, productId: 5, name: 'Red Rice', price: 0, quantity: 2.5, image: '🌾', unitCode: 'kg' }],
      }],
      selectedRequestRef: 'REQ-42',
      cycleStatus: 'OPEN',
      requestHistory: [{ id: 1, purchase_request_id: 42, changed_by: 1, action_type: 'CREATED', previous_status: null, new_status: 'DRAFT', change_summary: 'Created', changed_at: '2026-12-07', snapshot_data: {} }],
      onBack: () => {},
      onEditRequest: () => {},
      onCancelRequest: () => {},
      onConsolidatedDemand: () => {},
      bottomNavigation: null,
    }));
  });
  assert.match(container.textContent, /Edit Draft/);
  assert.match(container.textContent, /Cancel Request/);
  assert.match(container.textContent, /CREATED/);

  // 4. ConsolidatedDemandScreen renders real units instead of hardcoded packs
  await act(async () => {
    root.render(React.createElement(ConsolidatedDemandScreen, {
      t: translations.en,
      styles: stylesProxy,
      myRequests: [{
        id: 42, reference: 'REQ-42', cycleId: 9, cycleName: 'Dec Cycle', createdAt: 'Dec 7',
        status: 'Submitted', backendStatus: 'SUBMITTED', notes: '',
        items: [{ id: 1, productId: 5, name: 'Red Rice', price: 0, quantity: 2.5, image: '🌾', unitCode: 'kg' }],
      }],
      selectedRequestRef: 'REQ-42',
      consolidationRuns: [{
        id: 1, purchasing_cycle_id: 9, run_number: 1, status: 'COMPLETED', initiated_by: 1, completed_at: '2026-12-07',
        items: [{
          id: 9, consolidation_run_id: 1, product_id: 5,
          total_requested_quantity: 2.5, eligible_quantity: 2.5, rejected_quantity: 0, status: 'ELIGIBLE',
          product: { id: 5, product_code: 'RICE-5', product_name: 'Red Rice', unit: { id: 2, unit_code: 'KG', unit_name: 'Kilogram', abbreviation: 'kg' } },
        }],
      }],
      onBack: () => {},
      onMoqStatus: () => {},
      bottomNavigation: null,
    }));
  });
  assert.match(container.textContent, /2\.5 kg/);
  assert.doesNotMatch(container.textContent, /packs/);

  // 5. MoqStatusScreen omits unauthorized supplier quotation stub
  await act(async () => {
    root.render(React.createElement(MoqStatusScreen, {
      t: translations.en,
      styles: stylesProxy,
      myRequests: [],
      selectedRequestRef: 'REQ-42',
      consolidationRuns: [],
      onBack: () => {},
      onMyRequests: () => {},
      bottomNavigation: null,
    }));
  });
  assert.doesNotMatch(container.textContent, /View Supplier Quotations/);

  // 5. PurchaseOrderDetailsScreen displays own-shop unit, expected delivery, and ack status
  await act(async () => {
    root.render(React.createElement(PurchaseOrderDetailsScreen, {
      backScreen: 'myPurchaseOrders',
      t: translations.en,
      styles: stylesProxy,
      renderFlowHeader: () => null,
      renderBottomNavigation: () => null,
      demoOrders: [],
      detailedOrder: {
        id: 'PO-77', supplier: 'Lanka Millers', cycle: 'Cycle #9', status: 'ISSUED',
        expectedDeliveryDate: '2026-12-15', acknowledgementStatus: 'ACKNOWLEDGED',
        total: null,
        items: [{ product: 'Red Rice', quantity: 10, unitPrice: 240, unitCode: 'kg', goodsValue: 2400 }],
      },
      setSelectedOrderId: () => {},
      setScreen: () => {},
      selectedOrderId: 'PO-77',
      onViewRelatedDeliveries: () => {},
    }));
  });
  assert.match(container.textContent, /10 kg × Rs\. 240/);
  assert.match(container.textContent, /Expected Delivery: 2026-12-15/);
  assert.match(container.textContent, /Supplier Acknowledgement: ACKNOWLEDGED/);
  assert.match(container.textContent, /LKR 2,400\.00/);
});
