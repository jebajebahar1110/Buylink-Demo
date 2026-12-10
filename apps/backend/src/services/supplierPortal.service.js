'use strict';

const db = require('../../models');
const { Transaction } = require('sequelize');
const { allocationJoins, paymentEvidence, verifiedPayment, verifierJoin, publishedPayments, publishedScope } = require('./supplierPaymentPublication');
const { fail, recordId } = require('./financeValues');
const { sql, org, user, dates, dateWhere } = require('./supplierOperations.service');

const eventSources = {
  RFQ: "SELECT 'RFQ' AS event_type,f.id AS entity_id,f.rfq_number AS reference,f.issued_at AS event_at FROM rfqs f JOIN rfq_supplier_invitations i ON i.rfq_id=f.id WHERE i.supplier_organization_id=:org AND f.status IN ('OPEN','UNDER_EVALUATION','SELECTED','CLOSED') AND f.issued_at IS NOT NULL",
  PO: "SELECT 'PO' AS event_type,o.id AS entity_id,o.po_number AS reference,o.issued_at AS event_at FROM purchase_orders o WHERE o.supplier_organization_id=:org AND o.status='ISSUED' AND o.issued_at IS NOT NULL",
  DELIVERY: "SELECT 'DELIVERY' AS event_type,b.id AS entity_id,o.po_number AS reference,b.dispatched_at AS event_at FROM delivery_batches b JOIN delivery_schedules s ON s.id=b.delivery_schedule_id JOIN purchase_orders o ON o.id=s.purchase_order_id AND o.supplier_organization_id=s.supplier_organization_id WHERE o.supplier_organization_id=:org AND o.status='ISSUED' AND b.dispatched_at IS NOT NULL",
  PAYMENT: "SELECT 'PAYMENT' AS event_type,p.id AS entity_id,p.payment_number AS reference,pub.published_at AS event_at" + publishedPayments + 'WHERE ' + publishedScope
};

async function notifications(req) {
  const { page = '1', limit = '25', unread } = req.query;
  if (typeof page !== 'string' || !/^[1-9]\d{0,3}$/.test(page) ||
      typeof limit !== 'string' || !/^[1-9]\d?$/.test(limit) || Number(limit) > 50 ||
      (unread !== undefined && unread !== 'true' && unread !== 'false')) fail('Invalid notification filters.');
  const q = { org: org(req), user: user(req), take: Number(limit) + 1, skip: (Number(page)-1)*Number(limit) };
  const rows = await sql('SELECT events.*,r.read_at FROM (' + Object.values(eventSources).join(' UNION ALL ') +
    ') events LEFT JOIN supplier_notification_reads r ON r.supplier_user_id=:user AND r.event_type=events.event_type AND r.entity_id=events.entity_id' +
    (unread === undefined ? '' : unread === 'true' ? ' WHERE r.read_at IS NULL' : ' WHERE r.read_at IS NOT NULL') +
    ' ORDER BY events.event_at DESC,events.event_type,events.entity_id DESC LIMIT :take OFFSET :skip', q);
  return { items: rows.slice(0, Number(limit)), next_page: rows.length === q.take ? Number(page) + 1 : null };
}

async function setNotificationRead(req) {
  const type = req.params.type;
  const source = Object.hasOwn(eventSources,type) && eventSources[type];
  if (!source) fail('Notification not found.',404);
  if (typeof req.body?.read !== 'boolean' || Object.keys(req.body).length !== 1) fail('Provide a boolean read field.');
  const q = { org: org(req), user: user(req), id: recordId(req.params.id), type };
  return db.sequelize.transaction(async transaction => {
    const [event] = await sql('SELECT * FROM (' + source + ') events WHERE entity_id=:id',q,transaction);
    if (!event) fail('Notification not found.',404);
    await db.sequelize.query(req.body.read
      ? 'INSERT INTO supplier_notification_reads (supplier_user_id,event_type,entity_id) VALUES (:user,:type,:id) ON DUPLICATE KEY UPDATE read_at=read_at'
      : 'DELETE FROM supplier_notification_reads WHERE supplier_user_id=:user AND event_type=:type AND entity_id=:id',
      { replacements:q,transaction });
    const [row] = await sql('SELECT read_at FROM supplier_notification_reads WHERE supplier_user_id=:user AND event_type=:type AND entity_id=:id',q,transaction);
    return { ...event, read_at: row?.read_at ?? null };
  });
}

const metrics = [
  ['rfqs','f.status','f.issued_at'," FROM rfq_supplier_invitations i JOIN rfqs f ON f.id=i.rfq_id WHERE i.supplier_organization_id=:org AND f.status IN ('OPEN','UNDER_EVALUATION','SELECTED','CLOSED')"],
  ['quotations','q.status','q.created_at',' FROM supplier_quotations q JOIN rfq_supplier_invitations i ON i.id=q.invitation_id WHERE i.supplier_organization_id=:org'],
  ['purchase_orders','o.status','o.issued_at'," FROM purchase_orders o WHERE o.supplier_organization_id=:org AND o.status='ISSUED'"],
  ['dispatches','b.status','b.dispatched_at'," FROM delivery_batches b JOIN delivery_schedules s ON s.id=b.delivery_schedule_id JOIN purchase_orders o ON o.id=s.purchase_order_id AND o.supplier_organization_id=s.supplier_organization_id WHERE o.supplier_organization_id=:org AND o.status='ISSUED' AND b.dispatched_at IS NOT NULL"],
  ['invoices','i.invoice_status','i.invoice_date',' FROM supplier_invoices i JOIN purchase_orders o ON o.id=i.purchase_order_id AND o.supplier_organization_id=i.supplier_organization_id WHERE i.supplier_organization_id=:org'],
  ['payments','p.payment_status','p.payment_date',publishedPayments + 'WHERE ' + publishedScope]
];

const missingTable = error => (error.original || error.parent || error).code === 'ER_NO_SUCH_TABLE';
async function summary(req) {
  const q = { org: org(req), ...dates(req.query) };
  return db.sequelize.transaction({readOnly:true,isolationLevel:Transaction.ISOLATION_LEVELS.REPEATABLE_READ}, async transaction => {
    const groups = [];
    for (const [key,status,date,join] of metrics) {
      const value = key === 'invoices' ? 'i.invoice_total' : key === 'payments' ? 'p.payment_amount' : null;
      try {
        const rows = await sql('SELECT ' + status + ' AS status,COUNT(*) AS total' +
          (value ? ',CAST(SUM(' + value + ') AS CHAR) AS amount' : '') + join + dateWhere(date,q) +
          ' GROUP BY ' + status + ' ORDER BY ' + status,q,transaction);
        groups.push([key,{ available:true, rows:rows.map(row => ({ ...row, total:String(row.total) })) }]);
      } catch (error) {
        if (key !== 'payments' || !missingTable(error)) throw error;
        groups.push([key,{ available:false, rows:[] }]);
      }
    }
    return { range: { from:q.from ?? null, to:q.to ?? null }, groups:Object.fromEntries(groups) };
  });
}

async function publishPayment(req) {
  const q = { id:recordId(req.params.id), actor:recordId(req.user.id), association:recordId(req.accessScope.associationId) };
  if (Object.keys(req.body || {}).length) fail('Publication does not accept a request body.');
  return db.sequelize.transaction(async transaction => {
    const [payment] = await sql('SELECT p.id FROM supplier_payment_transactions p' + verifierJoin +
      'WHERE p.id=:id AND v.association_id=:association FOR UPDATE',q,transaction);
    if (!payment) fail('Payment not found.',404);
    // Lock the allocation rows and the attribution chain before calculating the same evidence used by Supplier reads.
    await sql('SELECT id FROM supplier_payment_allocations WHERE supplier_payment_transaction_id=:id FOR UPDATE',q,transaction);
    await sql('SELECT a.id' + allocationJoins + 'WHERE a.supplier_payment_transaction_id=:id FOR UPDATE',q,transaction);
    const [evidence] = await sql('SELECT ' + paymentEvidence + ' AS publication_hash FROM supplier_payment_transactions p' +
      verifierJoin + 'WHERE p.id=:id AND v.association_id=:association AND ' + verifiedPayment,q,transaction);
    if (!evidence?.publication_hash) fail('Payment verification or allocation scope is invalid.',409);
    const [prior] = await sql('SELECT publication_hash,published_at FROM supplier_payment_publications WHERE payment_id=:id FOR UPDATE',q,transaction);
    if (prior?.publication_hash === evidence.publication_hash) return { payment_id:q.id, published_at:prior.published_at };
    await db.sequelize.query('INSERT INTO supplier_payment_publications (payment_id,published_by,publication_hash) VALUES (:id,:actor,:hash)' +
      ' ON DUPLICATE KEY UPDATE published_at=IF(publication_hash=VALUES(publication_hash),published_at,CURRENT_TIMESTAMP),' +
      ' published_by=IF(publication_hash=VALUES(publication_hash),published_by,VALUES(published_by)),publication_hash=VALUES(publication_hash)',
      { replacements:{...q,hash:evidence.publication_hash},transaction });
    await db.AuditLogs.create({user_id:q.actor,action:'SUPPLIER_PAYMENT_PUBLISHED',entity_type:'supplier_payment',entity_id:q.id,
      old_values:prior ? JSON.stringify({publication_hash:prior.publication_hash}) : null,
      new_values:JSON.stringify({publication_hash:evidence.publication_hash})},{transaction});
    const [publication] = await sql('SELECT published_at FROM supplier_payment_publications WHERE payment_id=:id',q,transaction);
    return { payment_id:q.id, published_at:publication.published_at };
  });
}

module.exports = { notifications, setNotificationRead, summary, publishPayment, missingTable };
