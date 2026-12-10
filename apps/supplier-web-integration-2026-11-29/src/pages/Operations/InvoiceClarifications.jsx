import { useEffect, useRef, useState } from 'react';
import {
  acknowledgeInvoiceClarification, listInvoiceClarifications, respondToInvoiceClarification
} from '../../services/supplierPortal.js';

const pendingByInvoice = new Map();
const labels = {
  AWAITING_ACKNOWLEDGEMENT: 'Awaiting acknowledgement', AWAITING_RESPONSE: 'Awaiting response',
  FINANCE_REVIEW_PENDING: 'Response under Finance review', FINANCE_RESOLUTION_PENDING: 'Finance resolution pending',
  OVERDUE: 'Overdue', INACTIVE: 'Inactive'
};

function lkr(value) {
  if (!/^\d+$/.test(String(value))) return '—';
  const amount = BigInt(value);
  return 'LKR ' + amount / 100n + '.' + String(amount % 100n).padStart(2, '0');
}

function confirmed(rows, action) {
  const row = rows.find(item => String(item.id) === action.id);
  return action.kind === 'acknowledge' ? row?.delivery?.state === 'SENT' && Boolean(row.delivery.sent_at)
    : row?.actions.some(item => item.type === 'RESPONSE' && !action.before.includes(String(item.id)) &&
      item.explanation === action.body.explanation && item.evidence_ref === action.body.evidence_ref);
}

export default function InvoiceClarifications({ invoiceId, token, onUnauthorized, language }) {
  const scope = JSON.stringify([token, String(invoiceId)]);
  const [opened, setOpened] = useState(() => pendingByInvoice.has(scope));
  const [rows, setRows] = useState(null);
  const [unavailable, setUnavailable] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(() => pendingByInvoice.get(scope) ?? null);
  const [retryReady, setRetryReady] = useState(false);
  const task = useRef(null);
  useEffect(() => () => task.current?.abort(), []);
  const local = { en: 'en-LK', ta: 'ta-LK', si: 'si-LK' }[language] ?? 'en-LK';

  function setUnconfirmed(action) {
    if (action) pendingByInvoice.set(scope, action);
    else pendingByInvoice.delete(scope);
    setPending(action);
    setRetryReady(false);
  }

  function report(failure) {
    if (failure.status === 401) {
      setUnconfirmed(null);
      setRows(null);
      onUnauthorized(token);
    } else if (failure.status === 403 || failure.status === 404) {
      setRows(null);
      setError(failure.status === 403 ? 'Clarification access denied.' : 'Clarifications are no longer available for this invoice.');
    } else setError(failure.status === 503 ? 'Clarification service is unavailable.' : 'Unable to confirm clarification state.');
  }

  async function refresh(action = pending, signal) {
    const list = await listInvoiceClarifications(invoiceId, { token, signal });
    if (signal?.aborted) return;
    setRows(list);
    if (action && confirmed(list, action)) {
      setUnconfirmed(null);
      setNotice(action.kind === 'acknowledge' ? 'Request acknowledged.' : 'Response submitted.');
    } else if (action) {
      setRetryReady(true);
      setError('The change is not visible yet. You can retry the same request.');
    }
  }

  async function run(action, readOnly = false) {
    if (task.current) return;
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    setNotice('');
    setRetryReady(false);
    try {
      if (!readOnly) {
        setUnconfirmed(action);
        if (action.kind === 'acknowledge') await acknowledgeInvoiceClarification(invoiceId, action.id, { token, signal });
        else await respondToInvoiceClarification(invoiceId, action.id, action.body, action.key, { token, signal });
      }
      if (!signal.aborted) await refresh(action, signal);
    } catch (failure) {
      if (signal.aborted) return;
      if (readOnly && !action && (failure.status === 409 || failure.status === 503)) {
        setUnavailable(
          failure.status === 503
            ? 'Clarification service is unavailable.'
            : 'No clarification workflow is available for this invoice.'
        );
        setRows(null);
      } else if (!readOnly && [400, 401, 403, 404, 409, 422].includes(failure.status)) {
        setUnconfirmed(null);
        setRows(null);
        if ([401, 403, 404].includes(failure.status)) report(failure);
        else setError('The request was rejected. Refresh the clarification before trying again.');
      } else report(failure);
    } finally {
      task.current = null;
      if (!signal.aborted) setBusy(false);
    }
  }

  function submit(event, row) {
    event.preventDefault();
    const values = new event.currentTarget.ownerDocument.defaultView.FormData(event.currentTarget);
    const explanation = String(values.get('explanation')).trim();
    const evidence_ref = String(values.get('evidence')).trim();
    if (!explanation || !evidence_ref) {
      setError('Enter an explanation and a supporting evidence reference.');
      return;
    }
    void run({ kind: 'response', id: String(row.id), key: crypto.randomUUID(),
      before: row.actions.map(item => String(item.id)), body: { explanation, evidence_ref } });
  }

  if (!opened) return <button type="button" onClick={() => { setOpened(true); void run(null, true); }}>Check invoice clarifications</button>;
  return <section aria-label="Invoice clarifications">
    <h3>Invoice clarifications</h3>
    {unavailable ? <p>{unavailable}</p> : <>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Checking clarification status…</p>}
      <button type="button" disabled={busy} onClick={() => void run(pending, true)}>{pending ? 'Check server status' : 'Refresh clarifications'}</button>
      {pending && retryReady && <button type="button" disabled={busy} onClick={() => void run(pending)}>Retry same request</button>}
      {rows?.length === 0 && <p>No clarification requests for this invoice.</p>}
      {rows?.map(row => {
        const response = row.actions.filter(item => item.type === 'RESPONSE').at(-1);
        const decision = response && row.actions.filter(item => item.type === 'RESOLUTION' &&
          String(item.response_id) === String(response.id)).at(-1)?.decision;
        const active = !row.closed_at && row.status !== 'INACTIVE';
        const acknowledged = row.delivery?.state === 'SENT' && Boolean(row.delivery.sent_at);
        return <article key={row.id}>
          <h4>Clarification #{row.id} · Invoice version #{row.invoice_id}</h4>
          <p>{row.closed_at ? 'Resolved' : labels[row.status] ?? row.status}</p>
          {acknowledged && row.delivery.due_at && <p>Response deadline: {new Date(row.delivery.due_at).toLocaleString(local)}</p>}
          <ul>{row.lines.map(line => <li key={line.invoice_item_id}>
            Line #{line.invoice_item_id} · Disputed {lkr(line.amount_cents)} · Still held {lkr(line.unresolved_cents)}
            <p>{line.reason} · Evidence: {line.evidence_ref}</p>
          </li>)}</ul>
          {row.actions.map(item => <p key={item.id}>{item.type === 'RESPONSE'
            ? 'Supplier response: ' + item.explanation : 'Finance decision: ' + item.decision + ' · ' + item.reason}
            {item.evidence_ref && ' · Evidence: ' + item.evidence_ref}</p>)}
          {active && !acknowledged && row.delivery?.state === 'AWAITING_ACKNOWLEDGEMENT' &&
            <button type="button" disabled={busy || Boolean(pending)} onClick={() =>
              void run({ kind: 'acknowledge', id: String(row.id) })}>Acknowledge request</button>}
          {active && acknowledged && (!response || decision === 'REJECT') &&
            <form key={response?.id ?? 'new'} onSubmit={event => submit(event, row)}>
              <fieldset disabled={busy || Boolean(pending)}>
                <label>Explanation<textarea name="explanation" maxLength={4000} required /></label>
                <label>Supporting evidence reference<input name="evidence" maxLength={255} required /></label>
                <button type="submit">Submit clarification response</button>
              </fieldset>
            </form>}
          {active && <p>Corrected invoice submission is unavailable. This workflow accepts references to existing evidence.</p>}
        </article>;
      })}
    </>}
  </section>;
}

