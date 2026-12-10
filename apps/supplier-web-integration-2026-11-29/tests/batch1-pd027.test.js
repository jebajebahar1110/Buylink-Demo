import assert from 'node:assert/strict';
import test from 'node:test';
import { apiBase, loadSupplierComponent, mountComponent } from './support/component-harness.mjs';
import { refuse } from './support/offline-guard.mjs';

const InvoiceClarifications = await loadSupplierComponent('pages/Operations/InvoiceClarifications.jsx');

for (const [invoiceId, status, expectedText] of [
  ['901', 503, 'Clarification service is unavailable.'],
  ['902', 409, 'No clarification workflow is available for this invoice.']
]) {
  test(`PD-027: InvoiceClarifications handles ${status} gracefully without crashing`, async t => {
    let unauthorizedCalls = 0;
    const mounted = await mountComponent(
      t,
      InvoiceClarifications,
      {
        invoiceId,
        token: 'fixture-token',
        language: 'en',
        onUnauthorized: () => { unauthorizedCalls += 1; }
      },
      {
        fetch: async url => {
          if (String(url) === apiBase + '/supplier/invoices/' + invoiceId + '/clarifications') {
            return Response.json(
              { success: false, message: status === 503 ? 'Clarification migration pending' : 'Unavailable' },
              { status }
            );
          }
          refuse(url);
        }
      }
    );

    await mounted.click(mounted.button('Check invoice clarifications'));

    assert.ok(mounted.container.textContent.includes(expectedText));
    assert.equal(mounted.container.querySelector('[role="alert"]'), null);
    assert.equal(
      [...mounted.container.querySelectorAll('button')].some(b => b.textContent.trim() === 'Acknowledge request'),
      false
    );
    assert.equal(
      [...mounted.container.querySelectorAll('button')].some(b => b.textContent.trim() === 'Submit clarification response'),
      false
    );
    assert.equal(unauthorizedCalls, 0);
  });
}
