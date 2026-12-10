import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createElement, act } from 'react';
import { JSDOM } from 'jsdom';
import { transformSync } from 'rolldown/utils';
import { denied, refuse } from './offline-guard.mjs';

const sourceRoot = new URL('../../src/', import.meta.url).href;
export const apiBase = 'https://supplier.test.invalid/api/v1';

export async function loadSupplierComponent(path) {
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (context.parentURL?.startsWith(sourceRoot) && specifier.startsWith('.')) {
        const candidate = new URL(specifier + '.jsx',context.parentURL);
        if (candidate.href.startsWith(sourceRoot) && existsSync(candidate)) {
          return nextResolve(candidate.href,context);
        }
      }
      return nextResolve(specifier,context);
    },
    load(url, context, nextLoad) {
      if (!url.startsWith(sourceRoot)) return nextLoad(url, context);
      if (url.endsWith('.css')) return { format:'module', source:'', shortCircuit:true };
      if (url.endsWith('.jsx') || url === sourceRoot+'config/apiConfig.js') {
        const file = fileURLToPath(url);
        const result = nextLoad(url, { ...context, format:'module' });
        const source = Buffer.from(result.source).toString();
        if (file.endsWith('.jsx')) {
          const result = transformSync(file,source,{jsx:{runtime:'automatic'}});
          assert.deepEqual(result.errors,[]);
          return { format:'module', source:result.code, shortCircuit:true };
        }
        return { format:'module', source:'import.meta.env = '+JSON.stringify({VITE_API_BASE_URL:apiBase})+';\n'+source, shortCircuit:true };
      }
      return nextLoad(url, context);
    }
  });
  try {
    return (await import(new URL(path,sourceRoot).href)).default;
  } finally {
    hooks.deregister();
  }
}

export async function mountComponent(t, Component, props, { fetch, XMLHttpRequest, session = {} } = {}) {
  const dom = new JSDOM('<main></main>',{url:'https://supplier.test.invalid/'});
  const {window} = dom;
  const container = window.document.querySelector('main');
  const descriptors = new Map();
  const originalDenied = denied.length;
  const globals = {
    window, document:window.document, navigator:window.navigator,
    HTMLElement:window.HTMLElement, Event:window.Event,
    sessionStorage:window.sessionStorage, IS_REACT_ACT_ENVIRONMENT:true,
    fetch:fetch ?? (()=>refuse('unmocked component fetch')),
    XMLHttpRequest:XMLHttpRequest ?? class { constructor(){refuse('unmocked XHR');} }
  };
  for (const [key,value] of Object.entries(globals)) {
    descriptors.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  window.fetch=globals.fetch;
  window.XMLHttpRequest=globals.XMLHttpRequest;
  for (const [key,value] of Object.entries(session)) window.sessionStorage.setItem(key,value);
  const {createRoot} = await import('react-dom/client');
  let root = createRoot(container);
  t.after(async()=>{
    try {
      await act(async()=>root.unmount());
    } finally {
      window.close();
      for (const [key,descriptor] of descriptors) {
        if (descriptor) Object.defineProperty(globalThis,key,descriptor);
        else delete globalThis[key];
      }
      assert.deepEqual(denied.slice(originalDenied),[],'Unexpected network activity');
    }
  });
  await act(async()=>root.render(createElement(Component,props)));
  return {
    container,
    async remount() {
      await act(async()=>root.unmount());
      root=createRoot(container);
      await act(async()=>root.render(createElement(Component,props)));
    },
    button(label) {
      const button=[...container.querySelectorAll('button')].find(node=>node.textContent.trim()===label);
      assert.ok(button,'Missing button: '+label);
      return button;
    },
    async click(element) { await act(async()=>element.click()); },
    async enter(element,value) {
      assert.ok(element,'Missing editable input');
      await act(async()=>{
        Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(element,value);
        element.dispatchEvent(new window.Event('input',{bubbles:true}));
      });
    }
  };
}
