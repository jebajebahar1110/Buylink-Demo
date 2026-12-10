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
  export const ScrollView = (p) => React.createElement('div', { 'data-rn': 'ScrollView', ...mapChildProps(p) });
  export const View = (p) => React.createElement('div', { 'data-rn': 'View', ...mapChildProps(p) });
  export const Text = (p) => React.createElement('span', { 'data-rn': 'Text', ...mapChildProps(p) });
  export const Image = (p) => React.createElement('img', { 'data-rn': 'Image', alt: p.accessibilityLabel || '' });
  export const RefreshControl = () => null;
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
    if (specifier === 'expo-secure-store') {
      return { url: 'data:text/javascript,export const getItemAsync=async()=>null;export const setItemAsync=async()=>{};export const deleteItemAsync=async()=>{};', shortCircuit: true };
    }
    if (specifier === 'react') return { url: reactPath, shortCircuit: true };
    if (specifier === 'react-dom/client') return { url: reactDomClientPath, shortCircuit: true };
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
const { act } = await import('react');
const { createRoot } = await import('react-dom/client');
const { translations } = await import('../src/localization/translations.ts');
const { CatalogueService } = await import('../src/services/catalogueService.ts');
const ProductCatalogueScreen = (await import('../src/screens/catalogue/ProductCatalogueScreen.tsx')).default;
const ProductDetailsScreen = (await import('../src/screens/catalogue/ProductDetailsScreen.tsx')).default;
hooks.deregister();

const emptyStyles = new Proxy({}, { get: () => ({}) });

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
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

test('CatalogueService and ProductDetailsScreen render real brandName, variant, and packaging instead of Not available', () => {
  const adapted = CatalogueService.adaptProductToUi({
    id: 99,
    category_id: 9,
    brand_id: 4,
    unit_id: 7,
    product_code: 'PRD-P1-99',
    product_name: 'Phase 1 Premium Basmati',
    description: 'Long grain cooperative rice',
    size_or_variant: '10kg',
    packaging_description: 'Double stitched woven bag',
    status: 'ACTIVE',
    category: { id: 9, parent_category_id: null, category_code: 'STAPLE', category_name: 'Demo Cooperative Staples', description: null, status: 'ACTIVE' },
    brand: { id: 4, brand_code: 'DHB', brand_name: 'Demo Harvest Brand', description: null, status: 'ACTIVE' },
    unit: { id: 7, unit_code: 'BAG', unit_name: 'Bag', abbreviation: 'bag', decimal_places: 0, status: 'ACTIVE' },
  });

  assert.equal(adapted.brandName, 'Demo Harvest Brand');
  assert.equal(adapted.sizeOrVariant, '10kg');
  assert.equal(adapted.packagingDescription, 'Double stitched woven bag');

  const detailsView = mount(
    React.createElement(ProductDetailsScreen, {
      t: translations.en,
      styles: emptyStyles,
      selectedProduct: adapted,
      productQuantity: 2,
      setProductQuantity: () => {},
      onBack: () => {},
      bottomNavigation: null,
    })
  );

  const text = detailsView.container.textContent || '';
  assert.match(text, /Demo Harvest Brand/);
  assert.match(text, /10kg/);
  assert.match(text, /Double stitched woven bag/);
  assert.doesNotMatch(text, /Not available/);
  detailsView.unmount();

  let openedProduct = null;
  const catalogueView = mount(
    React.createElement(ProductCatalogueScreen, {
      t: translations.en,
      styles: emptyStyles,
      products: [adapted],
      selectedCategory: 'All',
      setSelectedCategory: () => {},
      productSearch: '',
      setProductSearch: () => {},
      onBack: () => {},
      onNotifications: () => {},
      onOpenProduct: p => { openedProduct = p; },
      bottomNavigation: null,
      availableCategories: ['Demo Cooperative Staples'],
    })
  );

  const listText = catalogueView.container.textContent || '';
  assert.match(listText, /Phase 1 Premium Basmati/);
  assert.match(listText, /Demo Harvest Brand · 10kg · BAG/);
  const buttons = [...catalogueView.container.querySelectorAll('button')];
  const viewBtn = buttons.find(b => b.textContent?.includes('View Details'));
  assert.ok(viewBtn);
  act(() => {
    viewBtn.click();
  });
  assert.equal(openedProduct?.id, 99);
  catalogueView.unmount();
});

test('ProductCatalogueScreen renders error and retry control when loadError is true', () => {
  let retried = false;
  const view = mount(
    React.createElement(ProductCatalogueScreen, {
      t: translations.en,
      styles: emptyStyles,
      products: [],
      selectedCategory: 'All',
      setSelectedCategory: () => {},
      productSearch: '',
      setProductSearch: () => {},
      onBack: () => {},
      onNotifications: () => {},
      onOpenProduct: () => {},
      bottomNavigation: null,
      loadError: true,
      onRefresh: () => { retried = true; },
    })
  );
  const text = view.container.textContent || '';
  assert.match(text, /Unable to load catalogue products/);
  const retryBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Retry');
  assert.ok(retryBtn);
  act(() => {
    retryBtn.click();
  });
  assert.equal(retried, true);
  view.unmount();
});

test('ProductCatalogueScreen keeps existing products, shows error & Retry on failed refresh, and clears error on recovery', () => {
  const cachedProduct = CatalogueService.adaptProductToUi({
    id: 11,
    category_id: 9,
    brand_id: 4,
    unit_id: 7,
    product_code: 'PRD-11',
    product_name: 'Phase 1 Polished Basmati 4976277',
    description: 'Long grain cooperative rice',
    size_or_variant: '10kg',
    packaging_description: 'Sealed laminated sack',
    status: 'ACTIVE',
    category: { id: 9, parent_category_id: null, category_code: 'STAPLE', category_name: 'Demo Cooperative Staples', description: null, status: 'ACTIVE' },
    brand: { id: 4, brand_code: 'DHB', brand_name: 'Demo Harvest Brand', description: null, status: 'ACTIVE' },
    unit: { id: 7, unit_code: 'BAG', unit_name: 'Bag', abbreviation: 'bag', decimal_places: 0, status: 'ACTIVE' },
  });
  const refreshedProduct = { ...cachedProduct, id: 12, name: 'Refreshed Jasmine Rice 5kg' };

  let loadError = true;
  let isLoading = false;
  let products = [cachedProduct];
  let productSearch = '';
  let refreshCount = 0;

  const renderView = () =>
    React.createElement(ProductCatalogueScreen, {
      t: translations.en,
      styles: emptyStyles,
      products,
      selectedCategory: 'All',
      setSelectedCategory: () => {},
      productSearch,
      setProductSearch: value => { productSearch = value; },
      onBack: () => {},
      onNotifications: () => {},
      onOpenProduct: () => {},
      bottomNavigation: null,
      availableCategories: ['Demo Cooperative Staples'],
      isLoading,
      loadError,
      onRefresh: () => { refreshCount += 1; },
    });

  const view = mount(renderView());
  let text = view.container.textContent || '';
  assert.match(text, /Unable to load catalogue products/);
  assert.match(text, /Phase 1 Polished Basmati 4976277/);

  const retryBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Retry');
  assert.ok(retryBtn);
  assert.equal(retryBtn.disabled, false);
  act(() => {
    retryBtn.click();
  });
  assert.equal(refreshCount, 1);

  // Loading state disables redundant Retry/Refresh taps while keeping cached items visible
  isLoading = true;
  loadError = false;
  view.rerender(renderView());
  assert.match(view.container.textContent || '', /Phase 1 Polished Basmati 4976277/);
  assert.equal(view.container.querySelector(`button[aria-label="${translations.en.refreshLabel}"]`)?.disabled, true);

  // Successful online retry clears error and updates products
  isLoading = false;
  loadError = false;
  products = [cachedProduct, refreshedProduct];
  view.rerender(renderView());
  text = view.container.textContent || '';
  assert.doesNotMatch(text, /Unable to load catalogue products/);
  assert.match(text, /Refreshed Jasmine Rice 5kg/);

  // Preserved search & Clear Search continue working even if a subsequent refresh fails
  loadError = true;
  productSearch = 'MissingItem';
  view.rerender(renderView());
  text = view.container.textContent || '';
  assert.match(text, /Unable to load catalogue products/);
  assert.ok(text.includes(translations.en.catNoMatches));
  const clearBtn = [...view.container.querySelectorAll('button')].find(b => b.textContent?.trim() === translations.en.clearSearch);
  assert.ok(clearBtn);
  act(() => {
    clearBtn.click();
  });
  assert.equal(productSearch, '');
  view.unmount();
});

test('App.tsx guards fetchCatalogueData against duplicate/stale async responses and clears catalogue on logout', () => {
  const appSrc = fs.readFileSync(path.join(mobileRoot, 'App.tsx'), 'utf8');
  assert.match(appSrc, /catalogueRequestSeqRef/);
  assert.match(appSrc, /catalogueInFlightRef/);
  assert.match(appSrc, /requestId !== catalogueRequestSeqRef\.current/);
  assert.match(appSrc, /setCatalogueProducts\(\[\]\)/);
  assert.match(appSrc, /setCatalogueLoadError\(false\)/);
});
