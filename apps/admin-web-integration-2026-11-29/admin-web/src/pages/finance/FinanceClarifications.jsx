import { useEffect, useRef, useState } from 'react'
import {
  clarificationCents, clarificationDecimalCents, createInvoiceClarification, getInvoiceClarifications, getPoInvoices,
  processOverdueClarification, resolveInvoiceClarification, sendInvoiceClarification,
} from '../../services/api/financeApi.js'
import { hasRole, hasPermission } from '../../utils/authSession.js'

const pendingByInvoice = new Map()
const statuses = {
  AWAITING_ACKNOWLEDGEMENT: 'Awaiting Supplier acknowledgement',
  AWAITING_RESPONSE: 'Awaiting Supplier response',
  FINANCE_REVIEW_PENDING: 'Finance review pending',
  FINANCE_RESOLUTION_PENDING: 'Finance resolution pending',
  OVERDUE: 'Overdue',
  INACTIVE: 'Inactive',
}
const balanceLabels = {
  authorized_amount: 'Authorized',
  held_amount: 'Held',
  active_pending_reservations: 'Pending reservations',
  active_verified_reservations: 'Verified reservations',
  remaining_authorized_capacity: 'Remaining authorized capacity',
}

function lkr(value) {
  if (!/^\d+$/.test(String(value))) return '—'
  const amount = BigInt(value)
  return 'LKR ' + amount / 100n + '.' + String(amount % 100n).padStart(2, '0')
}

function sameLines(actual, expected, includeEvidence) {
  return actual.length === expected.length && expected.every(line => actual.some(saved =>
    String(saved.invoice_item_id) === line.invoice_item_id && String(saved.amount_cents) === line.amount_cents &&
    (!includeEvidence || (saved.reason === line.reason && saved.evidence_ref === line.evidence_ref))))
}

function confirmed(rows, action) {
  if (action.kind === 'create') return rows.some(row =>
    !action.before.includes(String(row.id)) && sameLines(row.lines, action.lines, true))
  const row = rows.find(item => String(item.id) === action.id)
  if (!row) return false
  if (action.kind === 'send') return Boolean(row.delivery)
  if (action.kind === 'overdue') return row.status !== 'OVERDUE' ||
    ['REMINDER', 'ESCALATION'].every(type => row.outbox?.some(event => event.type === type))
  return row.actions.some(item => item.type === 'RESOLUTION' && !action.before.includes(String(item.id)) &&
    String(item.response_id) === action.body.response_id && item.decision === action.body.decision &&
    item.reason === action.body.reason && item.evidence_ref === action.body.evidence_ref &&
    sameLines(item.lines ?? [], action.body.lines ?? [], false))
}

function collectedLines(form, lines, create) {
  return lines.flatMap(line => {
    const id = String(line.invoice_item_id ?? line.supplier_invoice_item_id)
    const value = String(form.get('amount-' + id) ?? '').trim()
    if (!value) return []
    const amount_cents = clarificationCents(value)
    if (!create && BigInt(amount_cents) > BigInt(line.unresolved_cents)) {
      throw new Error('Resolution exceeds the amount still held on line #' + id + '.')
    }
    const entry = { invoice_item_id: id, amount_cents }
    if (create) {
      entry.reason = String(form.get('reason-' + id) ?? '').trim()
      entry.evidence_ref = String(form.get('evidence-' + id) ?? '').trim()
      if (!entry.reason || !entry.evidence_ref) throw new Error('Provide a reason and evidence reference for each disputed line.')
    }
    return [entry]
  })
}

function ResolutionForm({ row, response, locked, submit }) {
  const [decision, setDecision] = useState('ACCEPT')
  return <form onSubmit={event => submit(event, decision)}>
    <fieldset disabled={locked}>
      <legend>Review Supplier response #{response.id}</legend>
      <label>Decision
        <select value={decision} onChange={event => setDecision(event.target.value)}>
          <option value="ACCEPT">Accept and resolve specified amounts</option>
          <option value="REJECT">Reject response</option>
          <option value="REQUIRE_CORRECTION">Require corrected invoice</option>
        </select>
      </label>
      {decision === 'ACCEPT' && row.lines.filter(line => BigInt(line.unresolved_cents) > 0n).map(line =>
        <label key={line.invoice_item_id}>
          Resolve LKR on line #{line.invoice_item_id} ({lkr(line.unresolved_cents)} held)
          <input name={'amount-' + line.invoice_item_id} inputMode="decimal" />
        </label>)}
      <label>Finance reason<input name="reason" maxLength={64} required /></label>
      <label>Supporting evidence reference<input name="evidence" maxLength={255} required /></label>
      <button type="submit">Record Finance decision</button>
    </fieldset>
  </form>
}

function Evidence({ comparison, invoiceId }) {
  if (String(comparison?.supplier_invoice_id) !== String(invoiceId)) return null
  return <details>
    <summary>PO and delivery / GRN evidence</summary>
    {(comparison.items ?? []).map(item => <div key={item.purchase_order_item_id}>
      <p>PO item #{item.purchase_order_item_id} · Ordered {item.ordered_quantity} · Received {item.received_quantity} · Accepted {item.accepted_quantity}</p>
      <ul>{(item.receipts ?? []).map(receipt => <li key={receipt.shop_receipt_item_id}>
        GRN #{receipt.shop_receipt_id} · Dispatch item #{receipt.delivery_batch_item_id} · Delivered {receipt.quantity_delivered} · Accepted {receipt.quantity_accepted}
      </li>)}</ul>
    </div>)}
  </details>
}

export default function FinanceClarifications({ invoice, comparison, user, onLogout }) {
  const id = String(invoice.id)
  const scope = JSON.stringify([user.associationId, user.id, id])
  const [rows, setRows] = useState(null)
  const [currentInvoice, setCurrentInvoice] = useState(invoice)
  const [pending, setPending] = useState(() => pendingByInvoice.get(scope) ?? null)
  const [retryReady, setRetryReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [unavailable, setUnavailable] = useState(false)
  const active = useRef(null)
  useEffect(() => () => active.current?.abort(), [])
  if (!hasRole(user, 'FINANCE_OFFICER') || !hasPermission(user, 'supplier_invoices.verify') || !invoice.ledger_balances) return null

  function setUnconfirmed(action) {
    if (action) pendingByInvoice.set(scope, action)
    else pendingByInvoice.delete(scope)
    setPending(action)
    setRetryReady(false)
  }

  async function run(action, readOnly = false) {
    if (active.current) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    setBusy(true)
    setError('')
    setNotice('')
    setRetryReady(false)
    try {
      if (!readOnly) {
        setUnconfirmed(action)
        if (action.kind === 'create') await createInvoiceClarification(id, action.lines, action.key)
        if (action.kind === 'send') await sendInvoiceClarification(id, action.id)
        if (action.kind === 'resolve') await resolveInvoiceClarification(id, action.id, action.body, action.key)
        if (action.kind === 'overdue') await processOverdueClarification(id, action.id)
      }
      if (signal.aborted) return
      const list = await getInvoiceClarifications(id, { signal })
      const refreshed = (await getPoInvoices(invoice.purchase_order_id)).find(row => String(row.id) === id)
      if (signal.aborted) return
      if (!refreshed?.ledger_balances) {
        setRows(null)
        setUnavailable(true)
        return
      }
      setCurrentInvoice(refreshed)
      setRows(list)
      if (action && confirmed(list, action)) {
        setUnconfirmed(null)
        setNotice(action.kind === 'send' ? 'Request queued. Waiting for Supplier acknowledgement.'
          : action.kind === 'resolve' ? 'Finance decision recorded. Resolved amounts return to unreviewed status.'
            : action.kind === 'overdue' ? 'Overdue status checked. Queued work is shown below.' : 'Clarification created.')
      } else if (action) {
        setRetryReady(true)
        setError('The change is not visible yet. You can retry the same request.')
      }
    } catch (failure) {
      if (signal.aborted) return
      if (failure.status === 401) {
        setUnconfirmed(null)
        setRows(null)
        onLogout()
      } else if (readOnly && !action && failure.status === 409) {
        setRows(null)
        setUnavailable(true)
      } else {
        if (!readOnly && [400, 403, 404, 409, 422].includes(failure.status)) {
          setUnconfirmed(null)
          setRows(null)
        }
        if (failure.status === 403 || failure.status === 404) setRows(null)
        setError(failure.message || 'Unable to confirm clarification state.')
      }
    } finally {
      active.current = null
      if (!signal.aborted) setBusy(false)
    }
  }

  const balances = currentInvoice.ledger_balances
  const invoiceLines = currentInvoice.SupplierInvoiceItems ?? []
  const actionable = currentInvoice.invoice_status === 'SUBMITTED' && Number(currentInvoice.is_current) === 1
  const locked = busy || Boolean(pending)
  return <section className="management-card" aria-label="Finance invoice clarifications">
    <h3>Invoice clarifications · #{id}</h3>
    {unavailable ? <p>Clarifications are unavailable for this invoice.</p> : <>
      <dl>
        <div><dt>Undisputed</dt><dd>{lkr(clarificationDecimalCents(currentInvoice.invoice_total) - clarificationDecimalCents(balances.held_amount))}</dd></div>
        {Object.entries(balanceLabels).map(([field, label]) =>
          <div key={field}><dt>{label}</dt><dd>LKR {balances[field]}</dd></div>)}
      </dl>
      <Evidence comparison={comparison} invoiceId={id} />
      <p>Corrected invoice creation is unavailable. Queued reminders and escalation are awaiting delivery routing.</p>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Checking clarification status…</p>}
      <button type="button" disabled={busy} onClick={() => void run(pending, true)}>{pending ? 'Check server status' : rows ? 'Refresh clarifications' : 'Load clarifications'}</button>
      {pending && retryReady && <button type="button" disabled={busy} onClick={() => void run(pending)}>Retry same request</button>}
      {rows?.length === 0 && <p>No clarification requests for this invoice.</p>}
      {rows && actionable && balances.lines.length > 0 && <form onSubmit={event => {
        event.preventDefault()
        try {
          const lines = collectedLines(new event.currentTarget.ownerDocument.defaultView.FormData(event.currentTarget), balances.lines, true)
          if (!lines.length) throw new Error('Enter an amount for at least one disputed line.')
          void run({ kind: 'create', lines, key: crypto.randomUUID(), before: rows.map(row => String(row.id)) })
        } catch (failure) { setError(failure.message) }
      }}>
        <fieldset disabled={locked}>
          <legend>Create line disputes</legend>
          {balances.lines.map(line => {
            const itemId = String(line.supplier_invoice_item_id)
            const item = invoiceLines.find(value => String(value.id) === itemId)
            return <fieldset key={itemId}>
              <legend>Invoice line #{itemId}</legend>
              {item && <p>Declared LKR {item.line_total} · PO item #{item.purchase_order_item_id}</p>}
              <p>Held LKR {line.held_amount} · Authorized LKR {line.authorized_amount}</p>
              <label>Disputed LKR<input name={'amount-' + itemId} inputMode="decimal" /></label>
              <label>Reason<input name={'reason-' + itemId} maxLength={64} /></label>
              <label>Evidence reference<input name={'evidence-' + itemId} maxLength={255} /></label>
            </fieldset>
          })}
          <button type="submit">Create clarification</button>
        </fieldset>
      </form>}
      {rows?.map(row => {
        const response = row.actions.filter(item => item.type === 'RESPONSE').at(-1)
        const decision = response && row.actions.filter(item => item.type === 'RESOLUTION' &&
          String(item.response_id) === String(response.id)).at(-1)?.decision
        const open = actionable && row.status !== 'INACTIVE' && !row.closed_at
        return <article key={row.id}>
          <h4>Clarification #{row.id}</h4>
          <p>{row.closed_at ? 'Resolved' : !row.delivery ? 'Draft' : statuses[row.status] ?? row.status}</p>
          {row.delivery?.state === 'SENT' && <p>
            Acknowledged {new Date(row.delivery.sent_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })}
            {' · Deadline '}{new Date(row.delivery.due_at).toLocaleString('en-LK', { timeZone: 'Asia/Colombo' })}
          </p>}
          <ul>{row.lines.map(line => <li key={line.invoice_item_id}>
            Line #{line.invoice_item_id} · Disputed {lkr(line.amount_cents)} · Still held {lkr(line.unresolved_cents)}
            <p>{line.reason} · Evidence: {line.evidence_ref}</p>
          </li>)}</ul>
          {row.actions.map(action => <p key={action.id}>{action.type === 'RESPONSE'
            ? 'Supplier response: ' + action.explanation : 'Finance decision: ' + action.decision + ' · ' + action.reason}
            {action.evidence_ref && ' · Evidence: ' + action.evidence_ref}</p>)}
          {row.outbox?.filter(event => event.type !== 'SEND').map(event =>
            <p key={event.type}>{event.type === 'REMINDER' ? 'Reminder' : 'Escalation'}: {event.acknowledged_at ? 'Acknowledged' : 'Queued, delivery unconfirmed'}</p>)}
          {open && !row.delivery && <button type="button" disabled={locked} onClick={() =>
            void run({ kind: 'send', id: String(row.id) })}>Queue clarification</button>}
          {open && row.status === 'OVERDUE' && <button type="button" disabled={locked} onClick={() =>
            void run({ kind: 'overdue', id: String(row.id) })}>Process overdue clarification</button>}
          {open && response && !['REJECT', 'REQUIRE_CORRECTION'].includes(decision) &&
            <ResolutionForm key={response.id} row={row} response={response} locked={locked}
              submit={(event, chosen) => {
                event.preventDefault()
                try {
                  if (decision === 'ACCEPT' && chosen !== 'ACCEPT') throw new Error('Only the remaining held amounts can be resolved.')
                  const form = new event.currentTarget.ownerDocument.defaultView.FormData(event.currentTarget)
                  const reason = String(form.get('reason')).trim()
                  const evidence_ref = String(form.get('evidence')).trim()
                  if (!reason || !evidence_ref) throw new Error('Provide a Finance reason and evidence reference.')
                  const body = { response_id: String(response.id), decision: chosen, reason, evidence_ref }
                  if (chosen === 'ACCEPT') {
                    body.lines = collectedLines(form, row.lines, false)
                    if (!body.lines.length) throw new Error('Enter an amount to resolve.')
                  }
                  void run({ kind: 'resolve', id: String(row.id), body, key: crypto.randomUUID(),
                    before: row.actions.map(action => String(action.id)) })
                } catch (failure) { setError(failure.message) }
              }} />}
        </article>
      })}
    </>}
  </section>
}

