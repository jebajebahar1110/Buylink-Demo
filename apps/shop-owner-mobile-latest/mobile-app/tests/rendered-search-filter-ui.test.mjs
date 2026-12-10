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
  const mapChildProps = ({ onPress, accessibilityRole, accessibilityLabel, accessibilityLiveRegion, style, contentContainerStyle, placeholderTextColor, showsHorizontalScrollIndicator, showsVerticalScrollIndicator, horizontal, keyboardShouldPersistTaps, refreshControl, resizeMode, ...rest }) => {
    const out = { ...rest };
    if (typeof onPress === 'function') out.onClick = onPress;
    if (accessibilityRole) out['data-role'] = accessibilityRole;
    if (accessibilityLabel) out['aria-label'] = accessibilityLabel;
    if (accessibilityLiveRegion) out['aria-live'] = accessibilityLiveRegion;
    return out;
  };
  export const SafeAreaView = (p) => React.createElement('div', { 'data-rn': 'SafeAreaView', ...mapChildProps(p) });
  export const ScrollView = ({ refreshControl, ...p }) =>
    React.createElement('div', { 'data-rn': 'ScrollView', ...mapChildProps(p) }, refreshControl, p.children);
  export const View = (p) => React.createElement('div', { 'data-rn': 'View', ...mapChildProps(p) });
  export const Text = (p) => React.createElement('span', { 'data-rn': 'Text', ...mapChildProps(p) });
  export const Image = (p) => React.createElement('img', { 'data-rn': 'Image', alt: p.accessibilityLabel || '' });
  export const RefreshControl = ({ onRefresh }) => React.createElement('button', { type: 'button', 'data-rn': 'RefreshControl', onClick: onRefresh }, 'PullRefresh');
  export const StatusBar = () => null;
  export const TouchableOpacity = ({ disabled, ...p }) =>
    React.createElement('button', { type: 'button', disabled: Boolean(disabled), 'data-rn': 'TouchableOpacity', ...mapChildProps(p) });
  export const TextInput = ({ onChangeText, placeholder, value, editable, ...p }) =>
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
  export const Alert = { alert: () => {} };
`);

const reactPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react/index.js')).href;
const reactDomClientPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react-dom/client.js')).href;

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') return { url: rnShimUrl, shortCircuit: true };
    if (specifier === 'react') return { url: reactPath, shortCircuit: true };
    if (specifier === 'react-dom/client') return { url: reactDomClientPath, shortCircuit: true };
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
const ProductCatalogueScreen = (await import('../src/screens/catalogue/ProductCatalogueScreen.tsx')).default;
const NotificationsScreen = (await import('../src/screens/notifications/NotificationsScreen.tsx')).default;
const PaymentHistoryScreen = (await import('../src/screens/payments/PaymentHistoryScreen.tsx')).default;
const MyDeliveriesScreen = (await import('../src/screens/deliveries/MyDeliveriesScreen.tsx')).default;
hooks.deregister();

const emptyStyles = new Proxy({}, { get: () => ({}) });

function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => { root.render(element); });
  return {
    container,
    rerender(next) {
      act(() => { root.render(next); });
    },
    unmount() {
      act(() => { root.unmount(); });
      container.remove();
    },
  };
}

function click(el) {
  act(() => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); });
}

test('Mobile translations include clearSearch, resetFilters, refreshLabel & clearFilter across en/ta/si', () => {
  for (const lang of ['en', 'ta', 'si']) {
    for (const key of ['clearSearch', 'resetFilters', 'refreshLabel', 'clearFilter']) {
      assert.equal(typeof translations[lang][key], 'string');
      assert.ok(translations[lang][key].trim().length > 0, `Missing ${lang}.${key}`);
    }
  }
});

test('ProductCatalogueScreen enforces Clear Search, Brand/Code matching, Active Chips, Empty Reset & Refresh reset', () => {
  const sampleProducts = [
    { id: 1, name: 'Basmati Rice', brandName: 'Serendib', code: 'PRD-001', sizeOrVariant: '5kg', price: 2500, category: 'Groceries', image: '🌾' },
    { id: 2, name: 'Dish Soap', brandName: 'Sparkle', code: 'PRD-002', sizeOrVariant: '500ml', price: 450, category: 'Household', image: '🧴' },
  ];

  let search = '';
  let category = 'All';
  let refreshed = 0;

  const renderScreen = () => React.createElement(ProductCatalogueScreen, {
    t: translations.en,
    styles: emptyStyles,
    products: sampleProducts,
    availableCategories: ['Groceries', 'Household'],
    selectedCategory: category,
    setSelectedCategory: v => { category = v; view.rerender(renderScreen()); },
    productSearch: search,
    setProductSearch: v => { search = v; view.rerender(renderScreen()); },
    onBack: () => {},
    onNotifications: () => {},
    onOpenProduct: () => {},
    bottomNavigation: null,
    onRefresh: () => { refreshed += 1; },
  });

  const view = mount(renderScreen());
  assert.equal(view.container.querySelector(`button[aria-label="${translations.en.clearSearch}"]`), null);

  search = 'Serendib';
  view.rerender(renderScreen());
  assert.ok(view.container.textContent.includes('Basmati Rice'));
  assert.equal(view.container.textContent.includes('Dish Soap'), false);
  const clearBtn = view.container.querySelector(`button[aria-label="${translations.en.clearSearch}"]`);
  assert.ok(clearBtn);

  category = 'Groceries';
  view.rerender(renderScreen());
  click(clearBtn);
  assert.equal(search, '');
  assert.equal(category, 'Groceries');

  search = 'NoMatch999';
  view.rerender(renderScreen());
  assert.ok(view.container.textContent.includes(translations.en.catNoMatches));
  const resetBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent.trim() === translations.en.resetFilters);
  assert.ok(resetBtn);
  click(resetBtn);
  assert.equal(search, '');
  assert.equal(category, 'All');

  search = 'Serendib';
  category = 'Groceries';
  view.rerender(renderScreen());
  assert.ok(view.container.querySelector(`button[aria-label="${translations.en.clearSearch}"]`));
  assert.ok(view.container.querySelector(`button[aria-label="${translations.en.clearFilter}: ${translations.en.catGroceries}"]`));
  const refreshBtn = view.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`);
  click(refreshBtn);
  assert.equal(refreshed, 1);
  assert.equal(search, '');
  assert.equal(category, 'All');
  view.unmount();

  const taView = mount(React.createElement(ProductCatalogueScreen, {
    t: translations.ta,
    styles: emptyStyles,
    products: sampleProducts,
    availableCategories: ['Groceries'],
    selectedCategory: 'Groceries',
    setSelectedCategory: () => {},
    productSearch: 'Rice',
    setProductSearch: () => {},
    onBack: () => {},
    onNotifications: () => {},
    onOpenProduct: () => {},
    bottomNavigation: null,
  }));
  assert.ok(taView.container.querySelector(`button[aria-label="${translations.ta.clearFilter}: ${translations.ta.catGroceries}"]`));
  taView.unmount();
});

test('NotificationsScreen, PaymentHistoryScreen & MyDeliveriesScreen support Refresh reset, chips & empty Reset Filters', () => {
  let notifFilter = 'Delivery';
  let notifRefresh = 0;
  const nView = mount(React.createElement(NotificationsScreen, {
    t: translations.en,
    styles: emptyStyles,
    renderFlowHeader: () => null,
    renderBottomNavigation: () => null,
    setScreen: () => {},
    sampleNotifications: [{ id: '1', category: 'Purchasing', title: 'RFQ', summary: 'Open', message: 'M', date: '2026-12-01' }],
    notificationFilter: notifFilter,
    setNotificationFilter: v => { notifFilter = v; },
    setSelectedNotificationId: () => {},
    readNotificationIds: [],
    loading: false,
    loadError: false,
    onRetry: () => {},
    onRefresh: () => { notifRefresh += 1; },
  }));
  const nReset = [...nView.container.querySelectorAll('button')].find(b => b.textContent.trim() === translations.en.resetFilters);
  assert.ok(nReset);
  click(nReset);
  assert.equal(notifFilter, 'All');
  click(nView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`));
  assert.equal(notifRefresh, 1);
  nView.unmount();

  let payOrder = 'PO-99';
  let payStatus = 'Pending';
  let payRefreshed = 0;
  const pView = mount(React.createElement(PaymentHistoryScreen, {
    t: translations.en,
    styles: emptyStyles,
    renderFlowHeader: () => null,
    renderBottomNavigation: () => null,
    setScreen: () => {},
    samplePayments: [{ id: 'PAY-1', amount: 100, status: 'Received', date: '2026-12-01', purchaseOrderIds: ['PO-1'] }],
    paymentFilter: payStatus,
    setPaymentFilter: v => { payStatus = v; },
    setSelectedPaymentId: () => {},
    paymentOrderFilter: payOrder,
    onClearOrderFilter: () => { payOrder = null; },
    backScreen: 'dashboard',
    isLoading: false,
    loadError: false,
    onRetry: () => {},
    onRefresh: () => { payRefreshed += 1; },
  }));
  const pRefresh = pView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`);
  click(pRefresh);
  assert.equal(payRefreshed, 1);
  assert.equal(payOrder, null);
  assert.equal(payStatus, 'All');
  pView.unmount();

  let delOrder = 'PO-99';
  let delRefreshed = 0;
  const dView = mount(React.createElement(MyDeliveriesScreen, {
    t: translations.en,
    styles: emptyStyles,
    renderFlowHeader: () => null,
    renderBottomNavigation: () => null,
    demoDeliveries: [{ id: 'DEL-1', orderId: 'PO-1', status: 'Pending' }],
    setSelectedDeliveryId: () => {},
    setScreen: () => {},
    selectedDeliveryId: '',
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
    deliveryOrderFilter: delOrder,
    onClearOrderFilter: () => { delOrder = null; },
    isLoading: false,
    loadError: false,
    detailsUnavailable: false,
    onRetry: () => {},
    onRefresh: () => { delRefreshed += 1; },
  }));
  const dReset = [...dView.container.querySelectorAll('button')].find(b => b.textContent.trim() === translations.en.resetFilters);
  assert.ok(dReset);
  click(dReset);
  assert.equal(delOrder, null);
  click(dView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`));
  assert.equal(delRefreshed, 1);
  dView.unmount();
});
