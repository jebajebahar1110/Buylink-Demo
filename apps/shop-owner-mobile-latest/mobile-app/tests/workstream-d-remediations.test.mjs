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

const alerts = [];
globalThis.__mobileWorkstreamDAlerts = alerts;
globalThis.__workstreamDApi = {
  get: async () => ({ data: [] }),
  post: async () => ({ data: { id: '900' } }),
};

const rnShimUrl = 'data:text/javascript,' + encodeURIComponent(`
  import React from 'react';
  const mapChildProps = ({ onPress, accessibilityRole, accessibilityLabel, accessibilityLiveRegion, accessibilityState, style, contentContainerStyle, placeholderTextColor, showsHorizontalScrollIndicator, keyboardShouldPersistTaps, textAlignVertical, multiline, maxLength, ...rest }) => {
    const out = { ...rest };
    if (typeof onPress === 'function') out.onClick = onPress;
    if (accessibilityRole) out['data-role'] = accessibilityRole;
    if (accessibilityLabel) out['aria-label'] = accessibilityLabel;
    if (accessibilityLiveRegion) out['aria-live'] = accessibilityLiveRegion;
    return out;
  };
  export const SafeAreaView = (p) => React.createElement('div', { 'data-rn': 'SafeAreaView', ...mapChildProps(p) });
  export const RefreshControl = ({ onRefresh }) => React.createElement('button', { type: 'button', 'data-rn': 'RefreshControl', onClick: onRefresh }, 'PullRefresh');
  export const ScrollView = ({ refreshControl, ...p }) => React.createElement('div', { 'data-rn': 'ScrollView', ...mapChildProps(p) }, refreshControl, p.children);
  export const View = (p) => React.createElement('div', { 'data-rn': 'View', ...mapChildProps(p) });
  export const Text = (p) => React.createElement('span', { 'data-rn': 'Text', ...mapChildProps(p) });
  export const TouchableOpacity = ({ disabled, ...p }) =>
    React.createElement('button', { type: 'button', disabled: Boolean(disabled), 'data-rn': 'TouchableOpacity', ...mapChildProps(p) });
  export const TextInput = ({ onChangeText, placeholder, value, keyboardType, editable, ...p }) =>
    React.createElement('input', {
      'data-rn': 'TextInput',
      placeholder,
      value: value ?? '',
      disabled: editable === false,
      onChange: (e) => onChangeText && onChangeText(e.target.value),
      ...mapChildProps(p),
    });
  export const ActivityIndicator = () => React.createElement('div', { 'data-rn': 'ActivityIndicator', 'aria-busy': 'true' });
  export const Platform = { OS: 'android', select: (m) => m.android ?? m.default };
  export const Alert = { alert: (...args) => globalThis.__mobileWorkstreamDAlerts.push(args) };
`);

const reactPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react/index.js')).href;
const reactDomClientPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react-dom/client.js')).href;

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') return { url: rnShimUrl, shortCircuit: true };
    if (specifier === 'expo-secure-store') {
      return { url: 'data:text/javascript,export const getItemAsync=async()=>null;export const setItemAsync=async()=>{};export const deleteItemAsync=async()=>{};', shortCircuit: true };
    }
    if (specifier === 'react') return { url: reactPath, shortCircuit: true };
    if (specifier === 'react-dom/client') return { url: reactDomClientPath, shortCircuit: true };
    if (specifier === './apiClient' && /\/(orderService|paymentService)\.ts$/.test(context.parentURL ?? '')) {
      return {
        url: 'data:text/javascript,export const ApiClient = { get: (...a) => globalThis.__workstreamDApi.get(...a), post: (...a) => globalThis.__workstreamDApi.post(...a) }',
        shortCircuit: true,
      };
    }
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
      const filePath = fileURLToPath(url);
      const source = fs.readFileSync(filePath, 'utf8');
      const compiled = ts.transpileModule(source, {
        fileName: filePath,
        compilerOptions: {
          module: ts.ModuleKind.ESNext,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.React,
          esModuleInterop: true,
        },
      });
      return { format: 'module', source: compiled.outputText, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const React = (await import('react')).default;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { translations } = await import('../src/localization/translations.ts');
const { OrderService } = await import('../src/services/orderService.ts');
const ConfirmDeliveryScreen = (await import('../src/screens/deliveries/ConfirmDeliveryScreen.tsx')).default;
const ReportDeliveryIssueScreen = (await import('../src/screens/deliveries/ReportDeliveryIssueScreen.tsx')).default;
const DeliveryDetailsScreen = (await import('../src/screens/deliveries/DeliveryDetailsScreen.tsx')).default;
const PaymentInformationScreen = (await import('../src/screens/payments/PaymentInformationScreen.tsx')).default;
const PaymentHistoryScreen = (await import('../src/screens/payments/PaymentHistoryScreen.tsx')).default;
const PaymentDetailsScreen = (await import('../src/screens/payments/PaymentDetailsScreen.tsx')).default;
hooks.deregister();

const styles = new Proxy({}, { get: () => ({}) });

async function mount(element) {
  const container = document.getElementById('root');
  container.innerHTML = '';
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  return {
    container,
    text: () => container.textContent || '',
    rerender: async next => act(async () => { root.render(next); }),
    unmount: async () => act(async () => { root.unmount(); }),
  };
}

function setInputValue(input, value) {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
}

test('OrderService.groupDeliveryItemsByBatch keeps DISCREPANCY_REPORTED batches confirmed with Discrepancy Reported status', () => {
  const grouped = OrderService.groupDeliveryItemsByBatch([
    {
      id: 101,
      delivery_batch_id: 10,
      po_allocation_id: 501,
      batch_number: 1,
      quantity_dispatched: '10.000',
      batch_item_status: 'DISCREPANCY_REPORTED',
      deliveryBatch: { id: 10, batch_number: 1, status: 'DELIVERED', dispatched_at: '2026-12-01', deliverySchedule: { id: 1, purchase_order_id: 77 } },
    },
    {
      id: 102,
      delivery_batch_id: 10,
      po_allocation_id: 502,
      batch_number: 1,
      quantity_dispatched: '5.000',
      batch_item_status: 'RECEIPT_CONFIRMED',
      deliveryBatch: { id: 10, batch_number: 1, status: 'DELIVERED', dispatched_at: '2026-12-01', deliverySchedule: { id: 1, purchase_order_id: 77 } },
    },
    {
      id: 201,
      delivery_batch_id: 20,
      po_allocation_id: 503,
      batch_number: 1,
      quantity_dispatched: '4.000',
      batch_item_status: 'RECEIPT_CONFIRMED',
      deliveryBatch: { id: 20, batch_number: 1, status: 'DELIVERED', dispatched_at: '2026-12-02', deliverySchedule: { id: 2, purchase_order_id: 78 } },
    },
    {
      id: 301,
      delivery_batch_id: 30,
      po_allocation_id: 504,
      batch_number: 1,
      quantity_dispatched: '3.000',
      batch_item_status: 'DISPATCHED',
      deliveryBatch: { id: 30, batch_number: 1, status: 'DISPATCHED', dispatched_at: '2026-12-03', deliverySchedule: { id: 3, purchase_order_id: 79 } },
    },
    {
      id: 401,
      delivery_batch_id: 40,
      po_allocation_id: 505,
      batch_number: 1,
      quantity_dispatched: '3.000',
      batch_item_status: 'DISCREPANCY_REPORTED',
      deliveryBatch: { id: 40, batch_number: 1, status: 'DISPATCHED', dispatched_at: '2026-12-04', deliverySchedule: { id: 4, purchase_order_id: 80 } },
    },
    {
      id: 402,
      delivery_batch_id: 40,
      po_allocation_id: 506,
      batch_number: 1,
      quantity_dispatched: '2.000',
      batch_item_status: 'DISPATCHED',
      deliveryBatch: { id: 40, batch_number: 1, status: 'DISPATCHED', dispatched_at: '2026-12-04', deliverySchedule: { id: 4, purchase_order_id: 80 } },
    },
  ]);

  const byId = Object.fromEntries(grouped.map(g => [g.id, g]));
  assert.equal(byId['10'].isConfirmed, true);
  assert.equal(byId['10'].status, 'Discrepancy Reported');
  assert.equal(byId['20'].isConfirmed, true);
  assert.equal(byId['20'].status, 'Confirmed');
  assert.equal(byId['30'].isConfirmed, false);
  assert.equal(byId['30'].status, 'DISPATCHED');
  assert.equal(byId['40'].isConfirmed, false);
  assert.equal(byId['40'].status, 'Discrepancy Reported');
});

test('DeliveryDetailsScreen shows DISCREPANCY_REPORTED receipt breakdown, correction history, and real unit', async () => {
  const view = await mount(React.createElement(DeliveryDetailsScreen, {
    t: translations.en,
    styles,
    renderFlowHeader: (title, back) => React.createElement('h1', { 'data-back': back }, title),
    renderBottomNavigation: () => null,
    demoDeliveries: [{
      id: '10',
      orderId: 'PO-77',
      supplier: 'Lanka Millers',
      status: 'Discrepancy Reported',
      isConfirmed: true,
      expected: 'Dec 1, 2026',
      tracking: 'TRK-10',
      items: [{ batchItemId: 101, product: 'Red Rice', quantity: 10, unitCode: 'kg' }],
    }],
    setSelectedDeliveryId: () => {},
    setScreen: () => {},
    selectedDeliveryId: '10',
    confirmedDeliveryIds: ['10'],
    issueType: 'Missing Products',
    setIssueType: () => {},
    issueSelectedProducts: [],
    setIssueSelectedProducts: () => {},
    issueDescription: '',
    setIssueDescription: () => {},
    setDeliveryIssueReports: () => {},
    setSelectedDeliveryIssueId: () => {},
    selectedDeliveryIssueId: '',
    deliveryIssueReports: [],
    confirmedReceipt: {
      id: 88,
      items: [{
        id: 500,
        delivery_batch_item_id: 101,
        quantity_accepted: '7.500',
        quantity_rejected: '1.500',
        quantity_damaged: '0.500',
        quantity_missing: '1.000',
      }],
    },
    receiptCorrections: [{
      id: 1,
      correction_number: 1,
      corrected_accepted_quantity: '8.000',
      corrected_rejected_quantity: '1.000',
      correction_reason: '[Missing Products] Recounted bags',
      verified_by: null,
    }],
  }));
  try {
    const content = view.text();
    assert.match(content, /Status: Discrepancy Reported/);
    assert.match(content, /10 kg/);
    assert.match(content, /Accepted: 7\.500 · Rejected: 1\.500 · Damaged: 0\.500 · Missing: 1\.000/);
    assert.match(content, /Receipt Correction History/);
    assert.match(content, /Correction #1 · Pending Verification/);
    assert.match(content, /Delivery Receipt Confirmed/);
  } finally {
    await view.unmount();
  }
});

test('ConfirmDeliveryScreen hides Report an Issue pre-confirmation, shows live Missing preview, and validates 3dp quantities', async () => {
  alerts.length = 0;
  const submitted = [];
  const baseProps = {
    t: translations.en,
    styles,
    renderFlowHeader: (title, back) => React.createElement('h1', { 'data-back': back }, title),
    renderBottomNavigation: () => null,
    demoDeliveries: [{
      id: '10',
      orderId: 'PO-77',
      supplier: 'Lanka Millers',
      items: [{ batchItemId: 101, product: 'Red Rice', quantity: 0.375, unitCode: 'kg' }],
    }],
    setSelectedDeliveryId: () => {},
    setScreen: () => {},
    selectedDeliveryId: '10',
    confirmedDeliveryIds: [],
    issueType: 'Missing Products',
    setIssueType: () => {},
    issueSelectedProducts: [],
    setIssueSelectedProducts: () => {},
    issueDescription: '',
    setIssueDescription: () => {},
    setDeliveryIssueReports: () => {},
    setSelectedDeliveryIssueId: () => {},
    selectedDeliveryIssueId: '',
    deliveryIssueReports: [],
    onConfirmReceipt: async (deliveryId, itemQuantities) => { submitted.push({ deliveryId, itemQuantities }); },
  };

  const view = await mount(React.createElement(ConfirmDeliveryScreen, baseProps));
  try {
    assert.doesNotMatch(view.text(), /Report an Issue/);
    assert.match(view.text(), /Dispatched: 0\.375 kg/);
    assert.match(view.text(), /Missing: 0 kg/);

    const inputs = view.container.querySelectorAll('input[data-rn="TextInput"]');
    const confirmBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent.includes(translations.en.deliveryUi12));
    assert.ok(confirmBtn);

    await act(async () => {
      setInputValue(inputs[0], '0.125');
      setInputValue(inputs[1], '0.125');
      setInputValue(inputs[2], '0.125');
    });
    assert.match(view.text(), /Missing: 0\.125 kg/);

    // 4-decimal input must be rejected
    await act(async () => {
      setInputValue(inputs[0], '0.1255');
    });
    await act(async () => { confirmBtn.click(); });
    assert.equal(submitted.length, 0);
    assert.match(alerts.at(-1)[1], /at most 3 decimal places/);

    // Valid 3-decimal float-sensitive sum (0.125 + 0.250 === 0.375) must succeed
    await act(async () => {
      setInputValue(inputs[0], '0.125');
      setInputValue(inputs[1], '0.250');
      setInputValue(inputs[2], '0.125');
    });
    await act(async () => { confirmBtn.click(); });
    assert.equal(submitted.length, 1);
    assert.deepEqual(submitted[0].itemQuantities['101'], { accepted: 0.125, rejected: 0.25, damaged: 0.125 });

    // Confirmed view exposes Report an Issue and recorded breakdown
    await view.rerender(React.createElement(ConfirmDeliveryScreen, {
      ...baseProps,
      confirmedDeliveryIds: ['10'],
      confirmedReceipt: {
        id: 88,
        items: [{
          id: 500,
          delivery_batch_item_id: 101,
          quantity_accepted: '0.125',
          quantity_rejected: '0.250',
          quantity_damaged: '0.125',
          quantity_missing: '0.000',
        }],
      },
    }));
    assert.match(view.text(), /Report an Issue/);
    assert.match(view.text(), /Recorded Receipt Quantities/);
    assert.match(view.text(), /Accepted: 0\.125 kg/);
  } finally {
    await view.unmount();
  }
});

test('ReportDeliveryIssueScreen navigates back to deliveryDetails, displays recorded receipt & unit, and validates 3dp', async () => {
  alerts.length = 0;
  const corrections = [];
  let description = 'Recounted missing rice sacks';
  let selectedProducts = ['101'];

  const renderIssue = () => React.createElement(ReportDeliveryIssueScreen, {
    t: translations.en,
    styles,
    renderFlowHeader: (title, back) => React.createElement('h1', { 'data-back': back }, title),
    renderBottomNavigation: () => null,
    demoDeliveries: [{
      id: '10',
      orderId: 'PO-77',
      items: [{ batchItemId: 101, product: 'Red Rice', quantity: 10, unitCode: 'kg' }],
    }],
    setSelectedDeliveryId: () => {},
    setScreen: () => {},
    selectedDeliveryId: '10',
    confirmedDeliveryIds: ['10'],
    issueType: 'Missing Products',
    setIssueType: () => {},
    issueSelectedProducts: selectedProducts,
    setIssueSelectedProducts: updater => {
      selectedProducts = typeof updater === 'function' ? updater(selectedProducts) : updater;
    },
    issueDescription: description,
    setIssueDescription: v => { description = v; },
    setDeliveryIssueReports: () => {},
    setSelectedDeliveryIssueId: () => {},
    selectedDeliveryIssueId: '',
    deliveryIssueReports: [],
    confirmedReceipt: {
      id: 88,
      items: [{
        id: 500,
        delivery_batch_item_id: 101,
        quantity_accepted: '8.000',
        quantity_rejected: '1.000',
        quantity_damaged: '0.500',
        quantity_missing: '1.000',
      }],
    },
    onSubmitCorrection: async (deliveryId, payload) => { corrections.push({ deliveryId, payload }); },
  });

  const view = await mount(renderIssue());
  try {
    assert.equal(view.container.querySelector('h1')?.getAttribute('data-back'), 'deliveryDetails');
    assert.match(view.text(), /Expected: 10 kg/);
    assert.match(view.text(), /Recorded \(kg\) — Accepted: 8\.000 · Rejected: 1\.000 · Damaged: 0\.500 · Missing: 1\.000/);
    assert.doesNotMatch(view.text(), /Received quantity: Not recorded/);

    const inputs = view.container.querySelectorAll('input[data-rn="TextInput"]');
    const submitBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent.includes(translations.en.deliveryUi53));
    assert.ok(submitBtn);

    await act(async () => {
      setInputValue(inputs[0], '7.1234');
      setInputValue(inputs[1], '1.000');
    });
    await act(async () => { submitBtn.click(); });
    assert.equal(corrections.length, 0);
    assert.match(alerts.at(-1)[1], /at most 3 decimal places/);

    await act(async () => {
      setInputValue(inputs[0], '7.125');
      setInputValue(inputs[1], '1.875');
    });
    await act(async () => { submitBtn.click(); });
    assert.equal(corrections.length, 1);
    assert.equal(corrections[0].payload.correctedAccepted, 7.125);
    assert.equal(corrections[0].payload.correctedRejected, 1.875);
  } finally {
    await view.unmount();
  }
});

test('PaymentInformationScreen keeps ShopAdvancesPanel accessible with paymentOrderFilter, displays amounts, filters/toggles POs, and enforces strict validation', async () => {
  const submittedAdvances = [];
  globalThis.__workstreamDApi = {
    get: async path => {
      if (path.startsWith('/payments/my-shop/advances')) {
        return {
          data: [
            {
              id: '55',
              purchase_order_id: '10',
              required_advance_amount: '100.00',
              verified_paid_amount: '40.00',
              outstanding_advance_amount: '60.00',
              status: 'PARTIAL',
            },
            {
              id: '56',
              purchase_order_id: '11',
              required_advance_amount: '200.00',
              verified_paid_amount: '0.00',
              outstanding_advance_amount: '200.00',
              status: 'PENDING',
            },
          ],
        };
      }
      return { data: [] };
    },
    post: async (path, body) => {
      submittedAdvances.push({ path, body });
      return { data: { id: '777' } };
    },
  };

  const view = await mount(React.createElement(PaymentInformationScreen, {
    t: translations.en,
    styles,
    renderFlowHeader: title => React.createElement('h1', null, title),
    renderBottomNavigation: () => null,
    setScreen: () => {},
    paymentInstructionsOpen: false,
    setPaymentInstructionsOpen: () => {},
    paymentOrderFilter: '10',
    onClearOrderFilter: () => {},
    backScreen: 'deliveryDetails',
    onViewPaymentHistory: () => {},
    obligations: [{
      id: 3, shop_id: 1, purchase_order_id: 10,
      allocated_goods_value: '100.00', allocated_transport_amount: '0.00', other_charges: '0.00',
      total_liability: '100.00', verified_advance_amount: '0.00', total_paid_amount: '0.00',
      outstanding_amount: '100.00', status: 'OPEN',
    }],
    financialSummary: {
      currency: 'LKR',
      liability: { status: 'unavailable', reason: 'Unverified', total: null, paid: null, outstanding: null },
      pending: { status: 'available', reason: null, by_liability: [] },
      gross_pending: { status: 'available', by_liability: [] },
      reversal_evidence: { status: 'available', entries: [] },
      payment_guidance: { status: 'unavailable', reason: 'Unverified', amount: null },
    },
    obligationsLoadError: false,
    paymentLoadError: false,
    summaryLoadError: false,
    onRetry: () => {},
    payments: [],
    isLoadingPayments: false,
    onSubmitPayment: async () => {},
    isSubmittingPayment: false,
    canReadAdvances: true,
    canSubmitAdvance: true,
  }));

  try {
    // Fail-closed security on PO payment form remains intact while advances are accessible
    assert.match(view.text(), /Total Liability: Unavailable/);
    assert.doesNotMatch(view.text(), /Submit Shop Payment/);
    const toggleAdvancesBtn = [...view.container.querySelectorAll('button')].find(b => /View shop advances/.test(b.textContent || ''));
    assert.ok(toggleAdvancesBtn);

    await act(async () => { toggleAdvancesBtn.click(); });
    await act(async () => { await Promise.resolve(); });

    assert.match(view.text(), /PO #10 \(Selected PO\)/);
    assert.match(view.text(), /Required LKR 100\.00 · Verified Paid LKR 40\.00 · Outstanding LKR 60\.00/);
    assert.doesNotMatch(view.text(), /PO #11/);

    const showAllBtn = [...view.container.querySelectorAll('button')].find(b => /Show all POs/.test(b.textContent || ''));
    assert.ok(showAllBtn);
    await act(async () => { showAllBtn.click(); });
    assert.match(view.text(), /PO #11/);

    const selectAdvanceBtn = [...view.container.querySelectorAll('button')].find(b => /Submit payment for advance #55/.test(b.textContent || ''));
    assert.ok(selectAdvanceBtn);
    await act(async () => { selectAdvanceBtn.click(); });

    const inputs = view.container.querySelectorAll('input[data-rn="TextInput"]');
    const submitAdvanceBtn = [...view.container.querySelectorAll('button')].find(b => /Submit advance payment/.test(b.textContent || ''));
    assert.ok(submitAdvanceBtn);

    // Reject bad reference
    await act(async () => {
      setInputValue(inputs[0], 'BAD REF!');
      setInputValue(inputs[1], 'REC-1');
      setInputValue(inputs[2], '30.5');
      setInputValue(inputs[3], '2026-12-05');
    });
    await act(async () => { submitAdvanceBtn.click(); });
    assert.equal(submittedAdvances.length, 0);
    assert.match(view.text(), /1–60 alphanumeric characters or hyphens/);

    // Reject amount > outstanding
    await act(async () => {
      setInputValue(inputs[0], 'ADV-REF-1');
      setInputValue(inputs[2], '60.01');
    });
    await act(async () => { submitAdvanceBtn.click(); });
    assert.equal(submittedAdvances.length, 0);
    assert.match(view.text(), /cannot exceed outstanding advance \(LKR 60\.00\)/);

    // Reject invalid calendar date
    await act(async () => {
      setInputValue(inputs[2], '30.5');
      setInputValue(inputs[3], '2026-02-31');
    });
    await act(async () => { submitAdvanceBtn.click(); });
    assert.equal(submittedAdvances.length, 0);
    assert.match(view.text(), /valid calendar date/);

    // Valid submission normalizes payment_amount to 2dp
    await act(async () => {
      setInputValue(inputs[3], '2026-12-05');
    });
    await act(async () => { submitAdvanceBtn.click(); });
    assert.equal(submittedAdvances.length, 1);
    assert.equal(submittedAdvances[0].path, '/payments/my-shop/advances');
    assert.equal(submittedAdvances[0].body.payment_amount, '30.50');
    assert.equal(submittedAdvances[0].body.payment_reference_number, 'ADV-REF-1');
  } finally {
    await view.unmount();
  }
});

test('PaymentHistoryScreen and PaymentDetailsScreen render exact LKR 2dp amounts, transactionNumber, and Payment Information entry', async () => {
  let openedPaymentInfo = 0;
  const hView = await mount(React.createElement(PaymentHistoryScreen, {
    t: translations.en,
    styles,
    renderFlowHeader: title => React.createElement('h1', null, title),
    renderBottomNavigation: () => null,
    setScreen: () => {},
    samplePayments: [
      {
        id: '12',
        transactionNumber: 'TXN-2026-009',
        amount: 1234.5,
        paymentAmount: '1234.50',
        status: 'Received',
        date: 'Dec 1, 2026',
        method: 'BANK_TRANSFER',
        transactionRef: 'REF-9',
        orderId: 'PO-77',
        purchaseOrderIds: ['77'],
      },
      {
        id: '13',
        amount: Number.NaN,
        status: 'Pending',
        date: 'Dec 2, 2026',
        method: 'CASH',
        transactionRef: 'REF-10',
        orderId: 'PO-78',
        purchaseOrderIds: ['78'],
      },
    ],
    paymentFilter: 'All',
    setPaymentFilter: () => {},
    setSelectedPaymentId: () => {},
    paymentOrderFilter: null,
    backScreen: 'dashboard',
    isLoading: false,
    loadError: false,
    onRetry: () => {},
    onOpenPaymentInformation: () => { openedPaymentInfo += 1; },
  }));

  try {
    const content = hView.text();
    assert.match(content, /TXN-2026-009/);
    assert.match(content, /LKR 1,234\.50/);
    assert.doesNotMatch(content, /Rs\./);
    assert.match(content, /Not available/);

    const infoBtn = [...hView.container.querySelectorAll('button')].find(b => /Payment Information & Advances/.test(b.textContent || ''));
    assert.ok(infoBtn);
    await act(async () => { infoBtn.click(); });
    assert.equal(openedPaymentInfo, 1);
  } finally {
    await hView.unmount();
  }

  const dView = await mount(React.createElement(PaymentDetailsScreen, {
    t: translations.en,
    styles,
    renderFlowHeader: title => React.createElement('h1', null, title),
    renderBottomNavigation: () => null,
    setScreen: () => {},
    samplePayments: [{
      id: '12',
      transactionNumber: 'TXN-2026-009',
      amount: 1234.5,
      paymentAmount: '1234.50',
      status: 'Received',
      date: 'Dec 1, 2026',
      method: 'BANK_TRANSFER',
      transactionRef: 'REF-9',
      orderId: 'PO-77',
      purchaseOrderIds: ['77'],
    }],
    selectedPaymentId: '12',
    setSelectedOrderId: () => {},
    paymentOrderFilter: null,
    onOpenRelatedOrder: () => {},
  }));

  try {
    assert.match(dView.text(), /LKR 1,234\.50/);
    assert.doesNotMatch(dView.text(), /Rs\./);
  } finally {
    await dView.unmount();
  }

  const badDView = await mount(React.createElement(PaymentDetailsScreen, {
    t: translations.en,
    styles,
    renderFlowHeader: title => React.createElement('h1', null, title),
    renderBottomNavigation: () => null,
    setScreen: () => {},
    samplePayments: [{
      id: '13',
      amount: Number.NaN,
      status: 'Pending',
      date: 'Dec 2, 2026',
      method: 'CASH',
      transactionRef: 'REF-10',
      orderId: 'PO-78',
      purchaseOrderIds: ['78'],
    }],
    selectedPaymentId: '13',
    setSelectedOrderId: () => {},
    paymentOrderFilter: null,
    onOpenRelatedOrder: () => {},
  }));

  try {
    assert.match(badDView.text(), /Amount unavailable/);
  } finally {
    await badDView.unmount();
  }
});
