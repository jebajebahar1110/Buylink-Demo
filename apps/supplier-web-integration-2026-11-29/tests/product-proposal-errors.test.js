import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act } from 'react';
import { loadSupplierComponent, mountComponent } from './support/component-harness.mjs';

const ProductProposals = await loadSupplierComponent('pages/ProductManagement/ProductProposals.jsx');
const fallback = 'Could not complete the proposal request.';

for (const [status, message, expected] of [
  [400, 'Unexpected proposal fields.', 'Unexpected proposal fields.'],
  [409, 'This proposal cannot be edited or submitted.', 'This proposal cannot be edited or submitted.'],
  [500, 'Internal database error details.', fallback],
  [400, { detail: 'Invalid message shape' }, fallback],
]) {
  test(`proposal save renders "${expected}" for HTTP ${status}`, async t => {
    let saves = 0;
    const ui = await mountComponent(t, ProductProposals, {
      token: 'proposal-session', language: 'en', onUnauthorized: () => assert.fail('Unexpected sign-out')
    }, {
      fetch: async (url, options) => {
        const path = new URL(url).pathname;
        if (options.method === 'POST') {
          assert.match(path, /\/product-proposals$/);
          saves++;
          return Response.json({ success: false, message }, { status });
        }
        const data = path.endsWith('/lookups')
          ? { categories: [{ id: '1', category_name: 'Food' }], brands: [], units: [{ id: '2', unit_name: 'Bag' }] }
          : { items: [], totalPages: 1 };
        return Response.json({ success: true, data });
      }
    });
    await ui.click(ui.button('Submit New Product'));
    await act(async () => {
      const form = ui.container.querySelector('form');
      form.dispatchEvent(new window.SubmitEvent('submit', {
        bubbles: true, cancelable: true, submitter: ui.button('Save draft')
      }));
    });
    assert.equal(saves, 1);
    assert.equal(ui.container.querySelector('[role="alert"]')?.textContent, expected);
    assert.equal(ui.container.querySelector('fieldset').disabled, status === 409 || status >= 500);
  });
}
