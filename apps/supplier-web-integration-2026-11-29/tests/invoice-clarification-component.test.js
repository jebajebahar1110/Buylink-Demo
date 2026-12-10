import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act } from 'react';
import { apiBase, loadSupplierComponent, mountComponent } from './support/component-harness.mjs';

const Panel = await loadSupplierComponent('pages/Operations/InvoiceClarifications.jsx');
const root = apiBase + '/supplier/invoices/10/clarifications';
const sentAt = '2026-12-03T04:00:00.000Z';
const dueAt = '2026-12-04T04:00:00.000Z';
const baseRow = {
  id: '3', invoice_id: '10', status: 'AWAITING_ACKNOWLEDGEMENT', closed_at: null,
  delivery: { state: 'AWAITING_ACKNOWLEDGEMENT', sent_at: null, due_at: null },
  lines: [{ invoice_item_id: '8', amount_cents: '101', unresolved_cents: '101', reason: 'QUANTITY', evidence_ref: 'GRN-42' }],
  actions: []
};
const response = (data, status = 200) => Response.json({ success: status === 200, data }, { status });
const props = token => ({ invoiceId: '10', token, onUnauthorized: () => assert.fail('Unexpected logout'), language: 'en' });

async function fillResponse(ui) {
  await act(async () => {
    const box = ui.container.querySelector('textarea');
    Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(box, 'GRN confirms quantity');
    box.dispatchEvent(new window.Event('input', { bubbles: true }));
  });
  await ui.enter(ui.container.querySelector('input[name=evidence]'), 'GRN-43');
}

test('Supplier acknowledges in-app delivery and sees only the server-confirmed SLA and own scoped response actions', async t => {
  const calls = [];
  let row = structuredClone(baseRow);
  const ui = await mountComponent(t, Panel, props('clarification-supplier'), {
    fetch: async (url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer clarification-supplier');
      calls.push([url, options.method]);
      if (url === root) return response([row]);
      if (url === root + '/3/acknowledge') {
        row = { ...row, status: 'AWAITING_RESPONSE', delivery: { state: 'SENT', sent_at: sentAt, due_at: dueAt } };
        return response(row.delivery);
      }
      assert.fail('Unexpected clarification endpoint ' + url);
    }
  });
  await ui.click(ui.button('Check invoice clarifications'));
  assert.match(ui.container.textContent, /GRN-42.*|LKR 1.01/);
  assert.doesNotMatch(ui.container.textContent, /Response deadline/);
  assert.doesNotMatch(ui.container.textContent, /Resolve dispute|Authorize|Release hold/);
  await ui.click(ui.button('Acknowledge request'));
  assert.match(ui.container.textContent, /Response deadline/);
  assert.match(ui.container.textContent, /Corrected invoice submission is unavailable/);
  assert.deepEqual(calls, [[root, 'GET'], [root + '/3/acknowledge', 'POST'], [root, 'GET']]);
});

test('uncertain Supplier response recovers by reading server state and never posts a duplicate', async t => {
  let row = { ...baseRow, status: 'AWAITING_RESPONSE', delivery: { state: 'SENT', sent_at: sentAt, due_at: dueAt } };
  let posts = 0;
  const ui = await mountComponent(t, Panel, props('supplier-lost-response'), {
    fetch: async (url, options) => {
      if (url === root) return response([row]);
      assert.equal(url, root + '/3/responses');
      assert.ok(options.headers['Idempotency-Key']);
      assert.deepEqual(JSON.parse(options.body), { explanation: 'GRN confirms quantity', evidence_ref: 'GRN-43' });
      posts++;
      row = { ...row, status: 'FINANCE_REVIEW_PENDING', actions: [
        { id: '5', type: 'RESPONSE', explanation: 'GRN confirms quantity', evidence_ref: 'GRN-43' }
      ] };
      throw Error('response lost');
    }
  });
  await ui.click(ui.button('Check invoice clarifications'));
  await fillResponse(ui);
  await ui.click(ui.button('Submit clarification response'));
  assert.ok(ui.button('Submit clarification response').disabled || ui.container.querySelector('fieldset').disabled);
  await ui.remount();
  await ui.click(ui.button('Check server status'));
  assert.match(ui.container.textContent, /Response submitted/);
  assert.match(ui.container.textContent, /GRN-43/);
  assert.equal(posts, 1);
  assert.doesNotMatch(ui.container.textContent, /Retry same request/);
});

test('unenrolled and expired sessions expose no clarification mutations', async t => {
  let expired;
  const ui = await mountComponent(t, Panel, { ...props('supplier-legacy'), onUnauthorized: token => { expired = token; } }, {
    fetch: async (url, options) => {
      assert.equal(url, root);
      assert.equal(options.method, 'GET');
      return response(null, 409);
    }
  });
  await ui.click(ui.button('Check invoice clarifications'));
  assert.match(ui.container.textContent, /No clarification workflow/);
  assert.equal(expired, undefined);
  assert.doesNotMatch(ui.container.textContent, /Acknowledge request|Submit clarification response/);
});

test('foreign invoice rows are rejected and a 401 uses the active Supplier token', async t => {
  let calls = 0;
  let expired;
  const ui = await mountComponent(t, Panel, { ...props('expired-supplier'), onUnauthorized: token => { expired = token; } }, {
    fetch: async () => ++calls === 1 ? response([{ ...baseRow, invoice_id: '99' }]) : response(null, 401)
  });
  await ui.click(ui.button('Check invoice clarifications'));
  assert.doesNotMatch(ui.container.textContent, /GRN-42/);
  await ui.click(ui.button('Refresh clarifications'));
  assert.equal(expired, 'expired-supplier');
});

