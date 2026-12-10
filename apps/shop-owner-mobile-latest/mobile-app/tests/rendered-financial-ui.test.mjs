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
const rnShimUrl = 'data:text/javascript,' + encodeURIComponent(`
  import React from 'react';
  const mapChildProps = ({ onPress, accessibilityRole, accessibilityLabel, accessibilityLiveRegion, accessibilityState, style, contentContainerStyle, placeholderTextColor, showsHorizontalScrollIndicator, keyboardShouldPersistTaps, ...rest }) => {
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
  export const ActivityIndicator = (p) => React.createElement('div', { 'data-rn': 'ActivityIndicator', 'aria-busy': 'true' });
  export const Platform = { OS: 'android', select: (m) => m.android ?? m.default };
  export const Alert = { alert: (...args) => globalThis.__mobileTestAlerts.push(args) };
`);

globalThis.__mobileTestAlerts = alerts;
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
const PaymentInformationScreen = (await import('../src/screens/payments/PaymentInformationScreen.tsx')).default;
hooks.deregister();

const styles = new Proxy({}, { get: () => ({}) });

function makeBaseProps(overrides = {}) {
  return {
    t: translations.en,
    styles,
    renderFlowHeader: (title) => React.createElement('h1', null, title),
    renderBottomNavigation: () => React.createElement('nav', null, 'bottom'),
    setScreen: () => {},
    paymentInstructionsOpen: false,
    setPaymentInstructionsOpen: () => {},
    paymentOrderFilter: null,
    backScreen: 'dashboard',
    onViewPaymentHistory: () => {},
    obligations: [],
    financialSummary: {
      currency: 'LKR',
      liability: { status: 'unavailable', reason: 'Liability completeness and freshness cannot be verified.', total: null, paid: null, outstanding: null },
      pending: { status: 'available', reason: null, by_liability: [] },
      gross_pending: { status: 'available', by_liability: [] },
      reversal_evidence: { status: 'available', entries: [] },
      payment_guidance: { status: 'unavailable', reason: 'Liability completeness and freshness cannot be verified.', amount: null },
    },
    obligationsLoadError: false,
    paymentLoadError: false,
    summaryLoadError: false,
    onRetry: () => {},
    payments: [],
    isLoadingPayments: false,
    onSubmitPayment: async () => {},
    isSubmittingPayment: false,
    canReadAdvances: false,
    canSubmitAdvance: false,
    ...overrides,
  };
}

async function renderScreen(props) {
  const container = document.getElementById('root');
  container.innerHTML = '';
  const root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(PaymentInformationScreen, props));
  });
  return {
    container,
    text: () => container.textContent || '',
    unmount: async () => act(async () => { root.unmount(); }),
  };
}

test('rendered PaymentInformationScreen shows loading indicator and hides form while loading', async () => {
  const view = await renderScreen(makeBaseProps({ isLoadingPayments: true }));
  try {
    assert.ok(view.container.querySelector('[data-rn="ActivityIndicator"]'));
    assert.match(view.text(), /Loading/);
    assert.doesNotMatch(view.text(), /Submit Shop Payment/);
  } finally {
    await view.unmount();
  }
});

test('rendered PaymentInformationScreen blocks form and shows unavailable totals without misleading API error', async () => {
  const view = await renderScreen(makeBaseProps({
    obligations: [{
      id: 3, shop_id: 1, purchase_order_id: 10,
      allocated_goods_value: '100.00', allocated_transport_amount: '0.00', other_charges: '0.00',
      total_liability: '100.00', verified_advance_amount: '0.00', total_paid_amount: '0.00',
      outstanding_amount: '100.00', status: 'OPEN',
    }],
    financialSummary: {
      currency: 'LKR',
      liability: { status: 'unavailable', reason: 'Liability completeness and freshness cannot be verified.', total: null, paid: null, outstanding: null },
      pending: { status: 'unavailable', reason: 'contains reversals', by_liability: null },
      gross_pending: { status: 'available', by_liability: [{ shop_po_liability_id: '3', amount: '40.00' }] },
      reversal_evidence: { status: 'available', entries: [{
        reversal_id: '4', shop_payment_transaction_id: '5', shop_payment_allocation_id: '6',
        shop_po_liability_id: '3', original_allocation_amount: '40.00', reversal_amount: '10.00',
      }] },
      payment_guidance: { status: 'unavailable', reason: 'Liability completeness and freshness cannot be verified.', amount: null },
    },
  }));
  try {
    const content = view.text();
    assert.match(content, /Service unavailable/);
    assert.match(content, /Total Liability: Unavailable/);
    assert.match(content, /Outstanding: Unavailable/);
    assert.match(content, /Gross pending \(un-netted\) for liability 3: LKR 40\.00/);
    assert.match(content, /Reversal 4 \(Payment #5\), liability 3: LKR 10\.00 on allocation 6 \(Original: LKR 40\.00\)/);
    assert.doesNotMatch(content, /Unable to load payment obligations/);
    assert.doesNotMatch(content, /Submit Shop Payment/);
  } finally {
    await view.unmount();
  }
});

test('rendered PaymentInformationScreen distinguishes API errors from empty state and triggers retry', async () => {
  let retries = 0;
  for (const flags of [
    { obligationsLoadError: true, expected: /Unable to load payment obligations/ },
    { paymentLoadError: true, expected: /Unable to load payment history/ },
    { summaryLoadError: true, financialSummary: null, expected: /Unable to load financial summary/ },
  ]) {
    const view = await renderScreen(makeBaseProps({ ...flags, onRetry: () => { retries++; } }));
    try {
      const content = view.text();
      assert.match(content, flags.expected);
      assert.doesNotMatch(content, /No payment obligations found/);
      assert.doesNotMatch(content, /LKR 0\.00/);
      assert.doesNotMatch(content, /Submit Shop Payment/);
      const retryBtn = [...view.container.querySelectorAll('[data-role="button"]')].find(el => /Try again/.test(el.textContent || ''));
      assert.ok(retryBtn);
      await act(async () => { retryBtn.click(); });
    } finally {
      await view.unmount();
    }
  }
  assert.ok(retries >= 3);
});

test('rendered PaymentInformationScreen preserves valid empty and legitimate zero states cleanly', async () => {
  const availableSummary = {
    currency: 'LKR',
    liability: { status: 'available', reason: null, total: '0.00', paid: '0.00', outstanding: '0.00' },
    pending: { status: 'available', reason: null, by_liability: [] },
    gross_pending: { status: 'available', by_liability: [] },
    reversal_evidence: { status: 'available', entries: [] },
    payment_guidance: { status: 'available', reason: null, amount: '0.00' },
  };
  const emptyView = await renderScreen(makeBaseProps({ obligations: [], financialSummary: availableSummary }));
  try {
    assert.match(emptyView.text(), /LKR 0\.00/);
    assert.match(emptyView.text(), /No Payment Liabilities/);
    assert.match(emptyView.text(), /No payment obligations found for your shop/);
    assert.doesNotMatch(emptyView.text(), /Submit Shop Payment/);
  } finally {
    await emptyView.unmount();
  }

  const settledSummary = {
    ...availableSummary,
    liability: { status: 'available', reason: null, total: '100.00', paid: '100.00', outstanding: '0.00' },
  };
  const zeroView = await renderScreen(makeBaseProps({
    obligations: [{
      id: 1, shop_id: 1, purchase_order_id: 9,
      allocated_goods_value: '100.00', allocated_transport_amount: '0.00', other_charges: '0.00',
      total_liability: '100.00', verified_advance_amount: '0.00', total_paid_amount: '100.00',
      outstanding_amount: '0.00', status: 'SETTLED',
    }],
    financialSummary: settledSummary,
  }));
  try {
    assert.match(zeroView.text(), /All Liabilities Settled/);
    assert.match(zeroView.text(), /Total Liability: LKR 100\.00/);
    assert.match(zeroView.text(), /Outstanding: LKR 0\.00/);
    assert.doesNotMatch(zeroView.text(), /Unavailable/);
    assert.doesNotMatch(zeroView.text(), /Submit Shop Payment/);
  } finally {
    await zeroView.unmount();
  }
});

test('rendered PaymentInformationScreen blocks incomplete row amounts and enforces non-binding guidance + form validation on submit', async () => {
  alerts.length = 0;
  const availableSummary = {
    currency: 'LKR',
    liability: { status: 'available', reason: null, total: '100.00', paid: '0.00', outstanding: '100.00' },
    pending: { status: 'available', reason: null, by_liability: [] },
    gross_pending: { status: 'available', by_liability: [] },
    reversal_evidence: { status: 'available', entries: [] },
    payment_guidance: { status: 'available', reason: null, amount: '100.00' },
  };

  const incompleteView = await renderScreen(makeBaseProps({
    obligations: [{
      id: 1, shop_id: 1, purchase_order_id: 9,
      allocated_goods_value: '100.00', allocated_transport_amount: '0.00', other_charges: '0.00',
      total_liability: null, verified_advance_amount: '0.00', total_paid_amount: '0.00',
      outstanding_amount: '100.00', status: 'OPEN',
    }],
    financialSummary: availableSummary,
  }));
  try {
    assert.match(incompleteView.text(), /Total Liability: Unavailable/);
    assert.doesNotMatch(incompleteView.text(), /Submit Shop Payment/);
  } finally {
    await incompleteView.unmount();
  }

  const submitted = [];
  const validView = await renderScreen(makeBaseProps({
    obligations: [{
      id: 11, shop_id: 1, purchase_order_id: 22,
      allocated_goods_value: '100.00', allocated_transport_amount: '0.00', other_charges: '0.00',
      total_liability: '100.00', verified_advance_amount: '0.00', total_paid_amount: '0.00',
      outstanding_amount: '100.00', status: 'OPEN',
    }],
    payments: [{ id: '90', amount: 25, paymentAmount: '25.00', status: 'Pending' }],
    financialSummary: availableSummary,
    onSubmitPayment: async (payload) => { submitted.push(payload); },
  }));
  try {
    assert.match(validView.text(), /Guidance max \(subject to backend validation\): LKR 100\.00/);
    assert.match(validView.text(), /Remaining Payable: LKR 75\.00/);

    const inputs = validView.container.querySelectorAll('input[data-rn="TextInput"]');
    const submitBtn = [...validView.container.querySelectorAll('button')].find(b => /Submit Payment/.test(b.textContent || ''));
    assert.ok(submitBtn);

    const setInput = (idx, val) => {
      const input = inputs[idx];
      const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set;
      setter.call(input, val);
      input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    };

    await act(async () => {
      setInput(0, 'TXN-BAD');
      setInput(1, '10.005');
    });
    await act(async () => { submitBtn.click(); });
    assert.equal(submitted.length, 0);
    assert.match(alerts.at(-1)[1], /two decimal places/);

    await act(async () => {
      setInput(0, 'TXN-OK-1');
      setInput(1, '25.5');
    });
    await act(async () => { submitBtn.click(); });
    assert.equal(submitted.length, 1);
    assert.equal(submitted[0].payment_amount, '25.50');
    assert.equal(submitted[0].allocations[0].shop_po_liability_id, '11');
  } finally {
    await validView.unmount();
  }
});
