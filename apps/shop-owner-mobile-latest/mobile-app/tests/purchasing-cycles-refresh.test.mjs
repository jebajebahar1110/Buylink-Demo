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
globalThis.__DEV__ = false;
Reflect.set(globalThis, 'require', () => 1);

const globalMockDefaults = {
  token: 'test-token-shop8',
  cyclesHandler: async () => ({ success: true, data: [] }),
  authMeHandler: async () => ({
    success: true,
    data: {
      user: {
        id: 80,
        full_name: 'Demo Shop Owner',
        email: 'shop8@example.com',
        phone: '+94770000008',
        roles: [{ code: 'SHOP_OWNER', name: 'Shop Owner' }],
      },
      accessScope: {
        associationId: 6,
        roleCodes: ['SHOP_OWNER'],
        shopOwnerStatus: 'OPERATIONAL',
        shopIds: [8],
      },
    },
  }),
};
globalThis.__cycleRefreshTestMock = { ...globalMockDefaults };

const rnShimUrl = 'data:text/javascript,' + encodeURIComponent(`
  import React from 'react';
  const mapChildProps = ({
    onPress, accessibilityRole, accessibilityLabel, accessibilityLiveRegion,
    accessibilityState, style, contentContainerStyle, placeholderTextColor,
    showsHorizontalScrollIndicator, showsVerticalScrollIndicator, horizontal,
    keyboardShouldPersistTaps, refreshControl, resizeMode, textAlignVertical,
    multiline, maxLength, keyboardType, secureTextEntry, behavior, ...rest
  }) => {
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
  export const KeyboardAvoidingView = (p) => React.createElement('div', { 'data-rn': 'KeyboardAvoidingView', ...mapChildProps(p) });
  export const Modal = ({ visible, children, ...p }) =>
    visible ? React.createElement('div', { 'data-rn': 'Modal', ...mapChildProps(p) }, children) : null;
  export const RefreshControl = ({ onRefresh, refreshing }) =>
    React.createElement('button', {
      type: 'button',
      'data-rn': 'RefreshControl',
      'data-refreshing': String(Boolean(refreshing)),
      onClick: onRefresh,
    }, 'PullRefresh');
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
  export const StyleSheet = { create: (s) => s };
  export const Platform = { OS: 'android', select: (m) => m.android ?? m.default };
  export const Alert = { alert: () => {} };
  export const Keyboard = { addListener: () => ({ remove: () => {} }) };
  export const useWindowDimensions = () => ({ width: 360, height: 800, scale: 2, fontScale: 1 });
`);

const apiClientShimUrl = 'data:text/javascript,' + encodeURIComponent(`
  export class ApiError extends Error {
    constructor(message, statusCode = 0, payload = null) {
      super(message);
      this.name = 'ApiError';
      this.statusCode = statusCode;
      this.payload = payload;
    }
  }
  export const setUnauthorizedHandler = () => {};
  export async function apiRequest(endpoint, options = {}) {
    if (globalThis.__cycleRefreshTestMock.liveApi) {
      return globalThis.__cycleRefreshTestMock.liveApi(endpoint, options);
    }
    if (endpoint === '/auth/me') return globalThis.__cycleRefreshTestMock.authMeHandler(options);
    if (endpoint === '/purchasing/cycles') return globalThis.__cycleRefreshTestMock.cyclesHandler(options);
    if (endpoint === '/shop/my-shop') {
      return {
        success: true,
        data: {
          shop: { id: 8, shop_code: 'SHP-8', shop_name: 'Demo Sunrise Retail Shop', status: 'ACTIVE', address: 'Colombo', email: null, phone: null },
          area: { id: 6, area_code: 'AREA-6', area_name: 'Area 6' },
          association: { id: 6, association_name: 'BuyLink Cooperative', phone: null, email: null },
          assignment: { assigned_at: '2026-12-01T00:00:00Z', status: 'ACTIVE' },
        },
      };
    }
    if (endpoint === '/payments/my-shop/financial-summary') {
      return {
        success: true,
        data: {
          currency: 'LKR',
          liability: { status: 'unavailable', total: null, paid: null, outstanding: null },
          pending: { status: 'unavailable', by_liability: null },
          gross_pending: { status: 'unavailable', by_liability: null },
          reversal_evidence: { status: 'unavailable', entries: null },
          payment_guidance: { status: 'unavailable', amount: null },
        },
      };
    }
    if (endpoint.startsWith('/notifications')) {
      return { success: true, data: { items: [], pagination: { total: 0, limit: 50, offset: 0 } } };
    }
    if (endpoint.startsWith('/purchasing/cycles/')) {
      return { success: true, data: [] };
    }
    return { success: true, data: [] };
  }
  export const ApiClient = {
    get: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'GET' }),
    post: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'POST', body }),
    put: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'PUT', body }),
    patch: (endpoint, body, options) => apiRequest(endpoint, { ...options, method: 'PATCH', body }),
    delete: (endpoint, options) => apiRequest(endpoint, { ...options, method: 'DELETE' }),
  };
`);

const reactPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react/index.js')).href;
const reactDomClientPath = pathToFileURL(path.join(repoRoot, 'supplier-web-integration-2026-11-29/node_modules/react-dom/client.js')).href;

const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'react-native') return { url: rnShimUrl, shortCircuit: true };
    if (specifier === 'expo-secure-store') {
      return {
        url: 'data:text/javascript,export const isAvailableAsync=async()=>true;export const getItemAsync=async()=>globalThis.__cycleRefreshTestMock.token;export const setItemAsync=async(k,v)=>{globalThis.__cycleRefreshTestMock.token=v;};export const deleteItemAsync=async()=>{globalThis.__cycleRefreshTestMock.token=null;};',
        shortCircuit: true,
      };
    }
    if (specifier === 'expo-status-bar') {
      return { url: 'data:text/javascript,export const StatusBar=()=>null;', shortCircuit: true };
    }
    if (specifier === 'react') return { url: reactPath, shortCircuit: true };
    if (specifier === 'react-dom/client') return { url: reactDomClientPath, shortCircuit: true };
    if (specifier.endsWith('/apiClient') || specifier === './apiClient' || specifier === './src/services/apiClient') {
      return { url: apiClientShimUrl, shortCircuit: true };
    }
    if (specifier.endsWith('.png')) {
      return { url: 'data:text/javascript,export default 1;', shortCircuit: true };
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
globalThis.React = React;
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { translations } = await import('../src/localization/translations.ts');
const PurchasingCyclesScreen = (await import('../src/screens/purchasing/PurchasingCyclesScreen.tsx')).default;
const App = (await import('../App.tsx')).default;
hooks.deregister();

const emptyStyles = new Proxy({}, { get: () => ({}) });

test('isolated rendered mobile demand workflow', {
  skip: !process.env.BUYLINK_NEXT_CYCLE_UI_PHASE
}, async () => {
  const origin = process.env.BUYLINK_NEXT_CYCLE_API;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  const phase = process.env.BUYLINK_NEXT_CYCLE_UI_PHASE;
  assert.ok(['demand', 'official'].includes(phase));
  const state = globalThis.__cycleRefreshTestMock;
  state.token = process.env.BUYLINK_NEXT_CYCLE_SHOP_SESSION;
  state.liveApi = async (endpoint, options) => {
    const response = await fetch(origin + '/api/v1' + endpoint, {
      method: options.method || 'GET',
      headers: { Authorization: 'Bearer ' + state.token, 'Content-Type': 'application/json' },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Isolated API request failed');
    return data;
  };
  const view = mount(React.createElement(App));
  const waitFor = async text => {
    for (let attempt = 0; attempt < 60; attempt++) {
      if (view.container.textContent?.includes(text)) return;
      await act(() => new Promise(resolve => setTimeout(resolve, 50)));
    }
    assert.match(view.container.textContent, new RegExp(text));
  };
  const click = async text => {
    await waitFor(text);
    const button = [...view.container.querySelectorAll('button')].find(node => node.textContent?.trim() === text)
      ?? [...view.container.querySelectorAll('button')].find(node => node.textContent?.includes(text));
    assert.ok(button, 'Missing control ' + text);
    await act(async () => { button.click(); });
  };
  try {
    await waitFor('Synthetic Shop A');
    if (phase === 'demand') {
      await click('Products');
      const product = process.env.BUYLINK_NEXT_CYCLE_PRODUCT;
      await waitFor(product);
      const name = [...view.container.querySelectorAll('span')].find(node => node.textContent === product);
      const details = name?.parentElement?.querySelector('button');
      assert.ok(details, 'Missing product details control');
      await act(async () => { details.click(); });
      await click(translations.en.catAdd);
      await click('+');
      await click('+');
      await click('Request Next Purchasing Cycle');
      await waitFor('Pending');
      await waitFor(product + ' × 3');
    } else {
      await click('Notifications');
      await waitFor('Purchasing cycle available');
      await click('Home');
      await click('My Requests');
      await waitFor('Cycle Opened');
      await click('Prepare Official Purchase Request');
      await click(translations.en.pur005);
      await click(translations.en.pur050);
      await waitFor(translations.en.pur116);
    }
  } finally {
    await view.unmount();
    delete state.liveApi;
  }
});

function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });
  return {
    container,
    rerender(nextElement) {
      act(() => {
        root.render(nextElement);
      });
    },
    async unmount() {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    },
  };
}

async function flushMicrotasks(turns = 6) {
  for (let i = 0; i < turns; i += 1) {
    await act(async () => {
      await Promise.resolve();
    });
  }
}

test('PurchasingCyclesScreen renders visible header Refresh button, prevents duplicate clicks while loading, and recovers from errors', async () => {
  const cycle63 = {
    id: 63,
    name: 'Demo Area 6 Presentation Demand',
    startDate: 'Dec 8, 2026',
    endDate: 'Dec 9, 2026',
    fullDate: 'Dec 8, 2026 - Dec 9, 2026',
    active: true,
    status: 'OPEN',
  };

  let refreshCount = 0;
  let isLoading = false;
  let loadError = null;
  let cycles = [];

  const renderScreen = () =>
    React.createElement(PurchasingCyclesScreen, {
      t: translations.en,
      styles: emptyStyles,
      purchasingCycleList: cycles,
      onBack: () => {},
      onSelectCycle: () => {},
      bottomNavigation: null,
      onRefresh: () => { refreshCount += 1; },
      isLoading,
      loadError,
    });

  const view = mount(renderScreen());
  const refreshBtn = () => view.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`);
  const pullBtn = () => view.container.querySelector('button[data-rn="RefreshControl"]');

  assert.ok(refreshBtn(), 'Header refresh button should be visible when onRefresh is provided');
  assert.match(refreshBtn().textContent || '', /Refresh/);
  assert.equal(refreshBtn().disabled, false);

  act(() => { refreshBtn().click(); });
  act(() => { pullBtn().click(); });
  assert.equal(refreshCount, 2);

  // While loading with existing cycles, cached cycles remain rendered and Refresh/Retry buttons are disabled
  cycles = [cycle63];
  isLoading = true;
  loadError = 'Temporary glitch';
  view.rerender(renderScreen());
  assert.match(view.container.textContent || '', /Demo Area 6 Presentation Demand/);
  assert.equal(refreshBtn().disabled, true);
  const retryWhileLoading = [...view.container.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Retry');
  assert.equal(retryWhileLoading?.disabled, true);

  // Tapping disabled buttons must not trigger extra refreshes
  act(() => {
    refreshBtn().click();
    retryWhileLoading?.click();
  });
  assert.equal(refreshCount, 2);

  // Error with Retry when not loading
  isLoading = false;
  loadError = 'Network timeout';
  view.rerender(renderScreen());
  assert.match(view.container.textContent || '', /Unable to load cycles/);
  assert.match(view.container.textContent || '', /Network timeout/);
  const retryBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Retry');
  assert.equal(retryBtn?.disabled, false);
  act(() => { retryBtn.click(); });
  assert.equal(refreshCount, 3);

  // Recovery clears error
  loadError = null;
  view.rerender(renderScreen());
  assert.doesNotMatch(view.container.textContent || '', /Unable to load cycles/);
  await view.unmount();

  // Without onRefresh prop, header Refresh button is omitted
  const staticView = mount(
    React.createElement(PurchasingCyclesScreen, {
      t: translations.en,
      styles: emptyStyles,
      purchasingCycleList: [],
      onBack: () => {},
      onSelectCycle: () => {},
      bottomNavigation: null,
    })
  );
  assert.equal(staticView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`), null);
  await staticView.unmount();
});

test('App refreshes purchasing cycles on tab open and return, deduplicates concurrent fetches, and handles errors cleanly', async () => {
  const backendCycle63 = {
    id: 63,
    association_id: 6,
    area_id: 6,
    cycle_code: 'DEMO-AREA6-20261208-PRESENT',
    cycle_name: 'Demo Area 6 Presentation Demand',
    description: null,
    status: 'OPEN',
    request_open_at: '2026-12-08T10:19:40.000Z',
    request_close_at: '2026-12-09T10:20:40.000Z',
    created_at: '2026-12-08T10:19:40.000Z',
    updated_at: '2026-12-08T10:19:40.000Z',
  };
  const backendCycle64 = {
    ...backendCycle63,
    id: 64,
    cycle_code: 'DEMO-AREA6-20261208-2',
    cycle_name: 'Emergency Presentation Cycle 64',
  };

  let cyclesCalls = 0;
  let nextCyclesMode = 'empty';
  let deferredResolve = null;

  globalThis.__cycleRefreshTestMock.token = 'test-token-shop8';
  globalThis.__cycleRefreshTestMock.cyclesHandler = async () => {
    cyclesCalls += 1;
    if (nextCyclesMode === 'deferred') {
      return new Promise(resolve => { deferredResolve = resolve; });
    }
    if (nextCyclesMode === 'fail') {
      throw new Error('Cycles API unavailable');
    }
    if (nextCyclesMode === 'cycle63') {
      return { success: true, data: [backendCycle63] };
    }
    if (nextCyclesMode === 'cycle64') {
      return { success: true, data: [backendCycle63, backendCycle64] };
    }
    return { success: true, data: [] };
  };

  const appView = mount(React.createElement(App));
  await flushMicrotasks(12);

  // Hydrated onto Dashboard with 0 cycles initially
  assert.match(appView.container.textContent || '', /Demo Sunrise Retail Shop \(Shop #8\)/);
  const callsAfterStartup = cyclesCalls;
  assert.ok(callsAfterStartup >= 1);

  // Now backend opens Cycle #63; tapping Purchasing tab must auto-refresh and display it
  nextCyclesMode = 'cycle63';
  const purchasingTabBtn = [...appView.container.querySelectorAll('button')].find(
    b => b.textContent?.includes(translations.en.navPurchasing)
  );
  assert.ok(purchasingTabBtn);
  act(() => { purchasingTabBtn.click(); });
  await flushMicrotasks(10);

  assert.equal(cyclesCalls, callsAfterStartup + 1);
  assert.match(appView.container.textContent || '', /Demo Area 6 Presentation Demand/);

  // Navigate into Cycle Details, then backend opens Cycle #64, and navigate Back -> auto-refreshes
  const cycle63Btn = [...appView.container.querySelectorAll('button')].find(
    b => b.textContent?.includes('Demo Area 6 Presentation Demand')
  );
  assert.ok(cycle63Btn);
  act(() => { cycle63Btn.click(); });
  await flushMicrotasks(6);
  assert.match(appView.container.textContent || '', /Cycle Details/);

  nextCyclesMode = 'deferred';
  const backBtn = [...appView.container.querySelectorAll('button')].find(
    b => b.textContent?.trim() === '‹'
  );
  assert.ok(backBtn);
  act(() => { backBtn.click(); });
  await flushMicrotasks(6);

  // Request is in flight from returning to Purchasing tab -> manual Refresh & PullRefresh must be deduplicated
  assert.equal(cyclesCalls, callsAfterStartup + 2);
  const headerRefreshBtn = appView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`);
  const pullRefreshBtn = appView.container.querySelector('button[data-rn="RefreshControl"]');
  assert.ok(headerRefreshBtn);
  assert.equal(headerRefreshBtn.disabled, true);
  act(() => {
    headerRefreshBtn.click();
    pullRefreshBtn?.click();
  });
  await flushMicrotasks(4);
  assert.equal(cyclesCalls, callsAfterStartup + 2, 'Concurrent triggers while loading must not issue duplicate requests');

  // Resolve in-flight request with Cycle #64
  deferredResolve({ success: true, data: [backendCycle63, backendCycle64] });
  await flushMicrotasks(8);
  assert.match(appView.container.textContent || '', /Emergency Presentation Cycle 64/);
  assert.equal(
    appView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`)?.disabled,
    false
  );

  // Manual refresh failure preserves cached cycles and displays Retry; Retry recovers
  nextCyclesMode = 'fail';
  act(() => {
    appView.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`).click();
  });
  await flushMicrotasks(8);
  assert.equal(cyclesCalls, callsAfterStartup + 3);
  assert.match(appView.container.textContent || '', /Cycles API unavailable/);
  assert.match(appView.container.textContent || '', /Demo Area 6 Presentation Demand/);

  nextCyclesMode = 'cycle64';
  const retryBtn = [...appView.container.querySelectorAll('button')].find(
    b => b.textContent?.trim() === 'Retry'
  );
  assert.ok(retryBtn);
  act(() => { retryBtn.click(); });
  await flushMicrotasks(8);
  assert.equal(cyclesCalls, callsAfterStartup + 4);
  assert.doesNotMatch(appView.container.textContent || '', /Cycles API unavailable/);

  await appView.unmount();
});
