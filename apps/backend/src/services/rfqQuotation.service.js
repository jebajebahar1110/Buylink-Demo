'use strict';

const { createHash } = require('node:crypto');
const { Op } = require('sequelize');
const db = require('../../models');
const fixed = require('./financeValues');

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function positiveId(value, label) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) throw httpError(400, `${label} must be a valid positive ID.`);
  return id;
}

function decimal(value, label, whole, scale) {
  const text = typeof value === 'string' || Number.isSafeInteger(value) ? String(value) : '';
  if (!new RegExp('^\\d{1,' + whole + '}(?:\\.\\d{1,' + scale + '})?$').test(text)) throw httpError(400, label + ' has invalid decimal precision.');
  return text;
}

function validity(input, fallback) {
  if (!Object.hasOwn(input, 'valid_until')) return fallback;
  if (input.valid_until === null) return null;
  const value = input.valid_until;
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) ||
      new Date(value).toISOString().slice(0, 10) !== value) throw httpError(400, 'valid_until must be a valid YYYY-MM-DD date or null.');
  const today = new Date().toISOString().slice(0, 10);
  if (value < today) throw httpError(400, 'valid_until cannot be in the past.');
  return new Date(value);
}

function draftVersion(quote) {
  return createHash('sha256').update(JSON.stringify([String(quote.id), (quote.items || []).map(item => String(item.id)).sort()])).digest('hex');
}

function withDraftVersion(quote) {
  if (quote.status !== 'DRAFT') return quote;
  return { ...(quote.toJSON ? quote.toJSON() : quote), draft_version: draftVersion(quote) };
}

async function lockSupplierRfq(rfqId, transaction) {
  const rfq = await db.RFQs.findOne({ where: { id: rfqId }, transaction, lock: transaction.LOCK.UPDATE });
  if (!rfq || rfq.status !== 'OPEN') throw httpError(409, 'This RFQ is no longer open.');
  return rfq;
}

async function quotationRfq(quotationId, supplierUser) {
  const quote = await db.SupplierQuotations.findOne({
    where: { id: positiveId(quotationId, 'Quotation ID') }, attributes: ['id'],
    include: [{ model: db.RFQSupplierInvitations, as: 'invitation', required: true,
      attributes: ['rfq_id'], where: { supplier_organization_id: supplierUser.supplier_organization_id } }]
  });
  if (!quote) throw httpError(404, 'Quotation not found.');
  return quote.invitation.rfq_id;
}

async function associationCycleIds(associationId) {
  const areas = await db.Areas.findAll({
    where: { association_id: associationId },
    attributes: ['id'],
    raw: true
  });
  if (!areas.length) return [];
  const cycles = await db.PurchasingCycles.findAll({
    where: { area_id: { [Op.in]: areas.map(a => a.id) } },
    attributes: ['id'],
    raw: true
  });
  return cycles.map(c => c.id);
}

async function getAssociationRfq(rfqId, associationId, transaction) {
  const cycleIds = await associationCycleIds(associationId);
  if (!cycleIds.length) throw httpError(404, 'RFQ not found.');
  const rfq = await db.RFQs.findOne({
    where: { id: positiveId(rfqId, 'RFQ ID'), purchasing_cycle_id: { [Op.in]: cycleIds } },
    include: [
      { model: db.RFQItems, as: 'items', include: [{ model: db.Products, as: 'product' }, { model: db.ProductUnits, as: 'unit' }] },
      { model: db.RFQSupplierInvitations, as: 'supplierInvitations', include: [{ model: db.SupplierOrganizations, as: 'supplierOrganization', attributes: ['id', 'supplier_code', 'organization_name', 'status'] }] },
      { model: db.QuotationDecisions, as: 'quotationDecisions', required: false, include: [{ model: db.SupplierQuotations, as: 'selectedQuotation', attributes: ['id', 'quotation_number', 'revision_number'] }] }
    ],
    transaction
  });
  if (!rfq) throw httpError(404, 'RFQ not found.');
  return rfq;
}

async function listRfqs(associationId) {
  const cycleIds = await associationCycleIds(associationId);
  if (!cycleIds.length) return [];
  return db.RFQs.findAll({
    where: { purchasing_cycle_id: { [Op.in]: cycleIds } },
    include: [{ model: db.RFQItems, as: 'items' }],
    order: [['created_at', 'DESC']]
  });
}

async function createRfq(input, user) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw httpError(400, 'A request body is required.');
  const cycleId = positiveId(input.purchasing_cycle_id, 'Purchasing cycle ID');
  const runId = positiveId(input.consolidation_run_id, 'Consolidation run ID');
  const title = String(input.title || '').trim();
  if (!title) throw httpError(400, 'RFQ title is required.');
  if (title.length > 180) throw httpError(400, 'RFQ title cannot exceed 180 characters.');

  const deadline = new Date(input.quotation_deadline);
  if (!input.quotation_deadline || Number.isNaN(deadline.getTime()) || deadline <= new Date()) {
    throw httpError(400, 'Quotation deadline must be a valid future date and time.');
  }

  const supplierIds = Array.isArray(input.supplier_organization_ids)
    ? [...new Set(input.supplier_organization_ids.map(id => positiveId(id, 'Supplier organization ID')))]
    : [];
  if (!supplierIds.length) throw httpError(400, 'At least one supplier organization must be invited.');

  const transaction = await db.sequelize.transaction();
  try {
    const areas = await db.Areas.findAll({ where: { association_id: user.association_id }, attributes: ['id'], transaction });
    const areaIds = areas.map(a => a.id);
    const cycle = await db.PurchasingCycles.findOne({
      where: { id: cycleId, area_id: { [Op.in]: areaIds } },
      transaction
    });
    if (!cycle) throw httpError(404, 'Purchasing cycle not found in your association.');

    const run = await db.ConsolidationRuns.findOne({
      where: { id: runId, purchasing_cycle_id: cycleId },
      transaction
    });
    if (!run) throw httpError(400, 'Consolidation run does not belong to the selected purchasing cycle.');
    if (run.status !== 'COMPLETED') throw httpError(409, 'Consolidation run must be completed before creating an RFQ.');
    const existingRfq = await db.RFQs.findOne({
      where: { consolidation_run_id: runId, status: { [Op.ne]: 'CANCELLED' } },
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (existingRfq) throw httpError(409, 'An active RFQ already exists for this consolidation run.');

    const consolidatedItems = await db.ConsolidationItems.findAll({
      where: { consolidation_run_id: runId, eligible_quantity: { [Op.gt]: 0 } },
      transaction
    });
    if (!consolidatedItems.length) throw httpError(400, 'The consolidation run has no eligible product quantities.');

    const productIds = consolidatedItems.map(item => item.product_id);
    const products = await db.Products.findAll({
      where: { id: { [Op.in]: productIds }, status: 'ACTIVE' },
      attributes: ['id', 'unit_id'],
      transaction
    });
    const productMap = new Map(products.map(p => [Number(p.id), p]));
    const rfqItems = consolidatedItems.map(item => {
      const product = productMap.get(Number(item.product_id));
      if (!product) throw httpError(400, `Product ${item.product_id} is not active or does not exist.`);
      return {
        consolidation_item_id: item.id,
        product_id: item.product_id,
        requested_quantity: item.eligible_quantity,
        unit_id: product.unit_id,
        remarks: null
      };
    });

    const suppliers = await db.SupplierOrganizations.findAll({
      where: { id: { [Op.in]: supplierIds }, status: { [Op.in]: ['ACTIVE', 'APPROVED'] } },
      attributes: ['id'],
      transaction
    });
    if (suppliers.length !== supplierIds.length) {
      throw httpError(400, 'Every invited supplier must be an approved, active supplier organization.');
    }

    const rfqNumber = `RFQ-${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}-${Math.floor(Math.random() * 900 + 100)}`;
    const rfq = await db.RFQs.create({
      purchasing_cycle_id: cycleId,
      consolidation_run_id: runId,
      rfq_number: rfqNumber,
      title,
      description: input.description ? String(input.description).trim() : null,
      quotation_deadline: deadline,
      status: 'DRAFT',
      created_by: user.id,
      issued_at: null
    }, { transaction });

    await db.RFQItems.bulkCreate(rfqItems.map(item => ({ ...item, rfq_id: rfq.id })), { transaction });
    await db.RFQSupplierInvitations.bulkCreate(supplierIds.map(supplierId => ({
      rfq_id: rfq.id,
      supplier_organization_id: supplierId,
      invited_by: user.id,
      response_deadline: deadline,
      status: 'INVITED',
      remarks: null
    })), { transaction });

    await transaction.commit();
    return getAssociationRfq(rfq.id, user.association_id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function issueRfq(rfqId, user) {
  const transaction = await db.sequelize.transaction();
  try {
    const rfq = await getAssociationRfq(rfqId, user.association_id, transaction);
    if (rfq.status !== 'DRAFT') throw httpError(409, 'Only a draft RFQ can be issued.');
    if (new Date(rfq.quotation_deadline) <= new Date()) throw httpError(400, 'Quotation deadline has already passed.');
    if (!rfq.items || !rfq.items.length || !rfq.supplierInvitations || !rfq.supplierInvitations.length) {
      throw httpError(400, 'RFQ requires at least one product and one supplier invitation.');
    }
    const invalidSupplier = rfq.supplierInvitations.find(
      inv => !['ACTIVE', 'APPROVED'].includes(inv.supplierOrganization?.status)
    );
    if (invalidSupplier) {
      throw httpError(409, 'All invited suppliers must remain approved and active before issuing the RFQ.');
    }
    await rfq.update({ status: 'OPEN', issued_at: new Date() }, { transaction });
    await transaction.commit();
    return getAssociationRfq(rfq.id, user.association_id);
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function listRfqQuotations(rfqId, associationId) {
  const rfq = await getAssociationRfq(rfqId, associationId);
  return db.SupplierQuotations.findAll({
    where: { is_current: true, status: { [Op.ne]: 'DRAFT' } },
    include: [
      { model: db.RFQSupplierInvitations, as: 'invitation', where: { rfq_id: rfq.id }, required: true,
        include: [{ model: db.SupplierOrganizations, as: 'supplierOrganization', attributes: ['id', 'supplier_code', 'organization_name'] }] },
      { model: db.SupplierQuotationItems, as: 'items', include: [{ model: db.RFQItems, as: 'rfqItem' }] }
    ],
    order: [['submitted_at', 'ASC'], ['created_at', 'ASC']]
  });
}

async function decideQuotation(rfqId, input, user) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw httpError(400, 'A request body is required.');
  const selectedQuotationId = positiveId(input.selected_quotation_id, 'Selected quotation ID');
  const justification = String(input.justification || '').trim();
  if (!justification) throw httpError(400, 'A justification is required for supplier selection.');
  return db.sequelize.transaction(async transaction => {
    const rfq = await getAssociationRfq(rfqId, user.association_id, transaction);
    const lockedRfq = await db.RFQs.findOne({ where: { id: rfq.id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!lockedRfq || !['OPEN', 'UNDER_EVALUATION'].includes(lockedRfq.status)) throw httpError(409, 'This RFQ is not available for quotation selection.');
    const selected = await db.SupplierQuotations.findOne({
      where: { id: selectedQuotationId, status: 'SUBMITTED' },
      include: [{ model: db.RFQSupplierInvitations, as: 'invitation', where: { rfq_id: rfq.id }, required: true },
        { model: db.SupplierQuotationItems, as: 'items', attributes: ['currency_code'] }],
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (!selected) throw httpError(404, 'Submitted quotation not found for this RFQ.');
    if (selected.valid_until && String(selected.valid_until).slice(0, 10) < new Date().toISOString().slice(0, 10)) {
      throw httpError(409, 'The selected quotation has expired.');
    }
    if (!selected.items?.length || selected.items.some(item => item.currency_code !== 'LKR')) {
      throw httpError(409, 'The selected quotation must contain LKR lines for purchase-order creation.');
    }
    const newerOffer = await db.SupplierQuotations.findOne({
      where: { invitation_id: selected.invitation_id, status: 'SUBMITTED', revision_number: { [Op.gt]: selected.revision_number } },
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (newerOffer) throw httpError(409, 'The submitted quotation has been superseded.');
    const previousDecision = await db.QuotationDecisions.findOne({ where: { rfq_id: rfq.id },
      order: [['decision_number', 'DESC']], transaction, lock: transaction.LOCK.UPDATE });
    await db.QuotationDecisions.update({ is_current: false }, { where: { rfq_id: rfq.id, is_current: true }, transaction });
    await db.QuotationDecisions.create({
      rfq_id: rfq.id,
      selected_quotation_id: selected.id,
      decision_number: Number(previousDecision?.decision_number ?? 0) + 1,
      is_current: true,
      decision_status: 'SELECTED',
      justification,
      decided_by: user.id,
      decided_at: new Date()
    }, { transaction });

    const invitationIds = rfq.supplierInvitations.map(inv => inv.id);
    const allQuotes = await db.SupplierQuotations.findAll({
      where: { invitation_id: { [Op.in]: invitationIds }, status: { [Op.in]: ['DRAFT', 'SUBMITTED'] } },
      order: [['revision_number', 'DESC']], transaction, lock: transaction.LOCK.UPDATE
    });
    const decidedInvitations = new Set();
    for (const quote of allQuotes) {
      if (quote.status === 'DRAFT') {
        await quote.update({ status: 'CLOSED', is_current: false }, { transaction });
        continue;
      }
      const key = String(quote.invitation_id);
      if (decidedInvitations.has(key)) {
        await quote.update({ status: 'SUPERSEDED', is_current: false }, { transaction });
        continue;
      }
      decidedInvitations.add(key);
      const isSelected = Number(quote.id) === selectedQuotationId;
      await quote.update({ status: isSelected ? 'ACCEPTED' : 'REJECTED', is_current: true }, { transaction });
      await db.RFQSupplierInvitations.update(
        { status: isSelected ? 'SELECTED' : 'NOT_SELECTED' },
        { where: { id: quote.invitation_id }, transaction }
      );
    }
    const withoutOffer = invitationIds.filter(id => !decidedInvitations.has(String(id)));
    if (withoutOffer.length) await db.RFQSupplierInvitations.update({ status: 'NOT_SELECTED' }, {
      where: { rfq_id: rfq.id, id: { [Op.in]: withoutOffer } }, transaction
    });
    await lockedRfq.update({ status: 'SELECTED' }, { transaction });
    if (db.AuditLogs?.create) {
      await db.AuditLogs.create({
        user_id: user.id,
        action: 'QUOTATION_SELECTED',
        entity_type: 'RFQ',
        entity_id: rfq.id,
        old_values: null,
        new_values: JSON.stringify({ selected_quotation_id: selected.id, justification }),
        ip_address: null,
        user_agent: null,
        request_id: null,
        created_at: new Date()
      }, { transaction });
    }
    return db.QuotationDecisions.findOne({
      where: { rfq_id: rfq.id, is_current: true },
      include: [{ model: db.SupplierQuotations, as: 'selectedQuotation' }], transaction
    });
  });
}

async function supplierRfqList(supplierOrganizationId) {
  const invitations = await db.RFQSupplierInvitations.findAll({
    where: { supplier_organization_id: supplierOrganizationId },
    include: [{ model: db.RFQs, as: 'rfq', where: { status: { [Op.in]: ['OPEN', 'UNDER_EVALUATION', 'SELECTED', 'CLOSED'] } }, required: true,
      include: [{ model: db.RFQItems, as: 'items', include: [{ model: db.Products, as: 'product' }, { model: db.ProductUnits, as: 'unit' }] }] }],
    order: [['invited_at', 'DESC']]
  });
  return invitations;
}

async function supplierRfqDetail(rfqId, supplierOrganizationId) {
  const invitation = await db.RFQSupplierInvitations.findOne({
    where: { rfq_id: positiveId(rfqId, 'RFQ ID'), supplier_organization_id: supplierOrganizationId },
    include: [{ model: db.RFQs, as: 'rfq', where: { status: { [Op.in]: ['OPEN', 'UNDER_EVALUATION', 'SELECTED', 'CLOSED'] } }, required: true,
      include: [{ model: db.RFQItems, as: 'items', include: [{ model: db.Products, as: 'product' }, { model: db.ProductUnits, as: 'unit' }] }] }]
  });
  if (!invitation) throw httpError(404, 'Invited RFQ not found.');
  return invitation;
}

async function createOrUpdateDraft(input, supplierUser) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw httpError(400, 'A request body is required.');
  const invitationId = positiveId(input.invitation_id, 'Invitation ID');
  const target = await db.RFQSupplierInvitations.findOne({ where: { id: invitationId, supplier_organization_id: supplierUser.supplier_organization_id }, attributes: ['rfq_id'] });
  if (!target) throw httpError(404, 'RFQ invitation not found.');
  return db.sequelize.transaction(async transaction => {
    const rfq = await lockSupplierRfq(target.rfq_id, transaction);
    const invitation = await db.RFQSupplierInvitations.findOne({
      where: { id: invitationId, rfq_id: rfq.id, supplier_organization_id: supplierUser.supplier_organization_id },
      include: [{ model: db.RFQs, as: 'rfq', where: { status: 'OPEN' }, required: true }],
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (!invitation) throw httpError(404, 'Open RFQ invitation not found.');
    if (new Date(invitation.response_deadline) <= new Date() || (rfq.quotation_deadline && new Date(rfq.quotation_deadline) <= new Date())) {
      throw httpError(409, 'The quotation deadline has passed.');
    }

    const current = await db.SupplierQuotations.findOne({
      where: { invitation_id: invitation.id, status: 'DRAFT' },
      include: [{ model: db.SupplierQuotationItems, as: 'items' }],
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (current && (current.status !== 'DRAFT' || input.draft_version !== draftVersion(current))) throw httpError(409, 'Draft changed. Reload before saving.');
    if (!current) {
      const submitted = await db.SupplierQuotations.findOne({ where: { invitation_id: invitation.id, is_current: true }, transaction, lock: transaction.LOCK.UPDATE });
      if (submitted || input.draft_version != null) throw httpError(409, 'Draft changed or quotation already submitted. Reload before saving.');
    }
    const lines = await validateQuotationLines(input.items, rfq.id, transaction);
    let quote = current;
    if (!quote) {
      quote = await db.SupplierQuotations.create({
        invitation_id: invitation.id,
        quotation_number: `Q-${rfq.rfq_number}-${invitation.id}`,
        revision_number: 1,
        is_current: true,
        submitted_by: supplierUser.id,
        submitted_at: null,
        valid_until: validity(input, null),
        status: 'DRAFT',
        revision_reason: null
      }, { transaction });
    } else {
      await quote.update({ valid_until: validity(input, quote.valid_until) }, { transaction });
      await db.SupplierQuotationItems.destroy({ where: { quotation_id: quote.id }, transaction });
    }
    await db.SupplierQuotationItems.bulkCreate(lines.map(line => ({ ...line, quotation_id: quote.id })), { transaction });
    return withDraftVersion(await db.SupplierQuotations.findByPk(quote.id, { include: [{ model: db.SupplierQuotationItems, as: 'items' }], transaction }));
  });
}

function validateQuotationLines(items, rfqId, transaction) {
  if (!Array.isArray(items) || items.length === 0) throw httpError(400, 'At least one quotation item is required.');
  const allowed = new Map();
  return db.RFQItems.findAll({ where: { rfq_id: rfqId }, transaction }).then(rfqItems => {
    for (const item of rfqItems) allowed.set(Number(item.id), Number(item.requested_quantity));
    const seen = new Set();
    return items.map(line => {
      const rfqItemId = positiveId(line?.rfq_item_id, 'RFQ item ID');
      if (seen.has(rfqItemId)) throw httpError(400, 'Duplicate RFQ item lines are not allowed.');
      seen.add(rfqItemId);
      if (!allowed.has(rfqItemId)) throw httpError(400, `RFQ item ${rfqItemId} does not belong to this RFQ.`);
      const offered = decimal(line.offered_quantity, 'Offered quantity', 9, 3);
      if (Number(offered) <= 0 || Number(offered) > allowed.get(rfqItemId)) throw httpError(400, 'Offered quantity is outside the permitted range.');
      const unitPrice = decimal(line.unit_price, 'Unit price', 13, 2);
      const currency = line.currency_code === undefined ? 'LKR' : line.currency_code;
      if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) throw httpError(400, 'Currency must be a three-letter uppercase code.');
      if (line.estimated_delivery_days != null && (!['number', 'string'].includes(typeof line.estimated_delivery_days) || !/^[1-9]\d*$/.test(String(line.estimated_delivery_days)))) throw httpError(400, 'Invalid estimated delivery days.');
      const days = line.estimated_delivery_days == null ? null : positiveId(line.estimated_delivery_days, 'Estimated delivery days');
      if (days > 4294967295) throw httpError(400, 'Estimated delivery days exceed the supported limit.');
      if (line.remarks != null && (typeof line.remarks !== 'string' || Buffer.byteLength(line.remarks, 'utf8') > 65535)) {
        throw httpError(400, 'Invalid item remarks.');
      }
      return {
        rfq_item_id: rfqItemId,
        offered_quantity: offered,
        unit_price: unitPrice,
        currency_code: currency,
        estimated_delivery_days: days,
        remarks: line.remarks ? String(line.remarks).trim() : null
      };
    });
  });
}

async function submitQuotation(quotationId, supplierUser, input = {}) {
  const rfqId = await quotationRfq(quotationId, supplierUser);
  return db.sequelize.transaction(async transaction => {
    await lockSupplierRfq(rfqId, transaction);
    const quote = await db.SupplierQuotations.findOne({
      where: { id: positiveId(quotationId, 'Quotation ID') },
      include: [{ model: db.RFQSupplierInvitations, as: 'invitation', where: { supplier_organization_id: supplierUser.supplier_organization_id }, required: true,
        include: [{ model: db.RFQs, as: 'rfq', required: true }] },
        { model: db.SupplierQuotationItems, as: 'items' }],
      transaction,
      lock: transaction.LOCK.UPDATE
    });
    if (!quote) throw httpError(404, 'Quotation not found.');
    if (quote.status !== 'DRAFT') throw httpError(409, 'Only a draft quotation can be submitted.');
    if (quote.invitation.rfq.status !== 'OPEN') throw httpError(409, 'This RFQ is no longer open for quotation submission.');
    if (new Date(quote.invitation.response_deadline) <= new Date() || (quote.invitation.rfq.quotation_deadline && new Date(quote.invitation.rfq.quotation_deadline) <= new Date())) {
      throw httpError(409, 'The quotation deadline has passed.');
    }
    if (!quote.items || !quote.items.length) throw httpError(400, 'Quotation must contain at least one offered item.');
    if (input.draft_version !== draftVersion(quote)) throw httpError(409, 'Draft changed. Reload before submitting.');
    if (Number(quote.revision_number) > 1) {
      const [superseded] = await db.SupplierQuotations.update({ is_current: false, status: 'SUPERSEDED' }, {
        where: { invitation_id: quote.invitation_id, status: 'SUBMITTED', revision_number: { [Op.lt]: quote.revision_number } }, transaction
      });
      if (superseded !== 1) throw httpError(409, 'The previous submitted offer is no longer eligible.');
    }
    await quote.update({ status: 'SUBMITTED', is_current: true, submitted_at: new Date(), submitted_by: supplierUser.id }, { transaction });
    await quote.invitation.update({ status: 'SUBMITTED' }, { transaction });
    return db.SupplierQuotations.findByPk(quote.id, {
      include: [{ model: db.SupplierQuotationItems, as: 'items' }], transaction
    });
  });
}

async function reviseQuotation(quotationId, input, supplierUser) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw httpError(400, 'A request body is required.');
  const reason = typeof input.revision_reason === 'string' ? input.revision_reason.trim() : '';
  if (!reason || Buffer.byteLength(reason, 'utf8') > 65535) throw httpError(400, 'A valid reason is required for a quotation revision.');
  const quoteId = positiveId(quotationId, 'Quotation ID');
  const rfqId = await quotationRfq(quoteId, supplierUser);
  return db.sequelize.transaction(async transaction => {
    await lockSupplierRfq(rfqId, transaction);
    const original = await db.SupplierQuotations.findOne({
      where: { id: quoteId, is_current: true },
      include: [{ model: db.RFQSupplierInvitations, as: 'invitation', where: { supplier_organization_id: supplierUser.supplier_organization_id }, required: true,
        include: [{ model: db.RFQs, as: 'rfq', where: { status: 'OPEN' }, required: true }] },
        { model: db.SupplierQuotationItems, as: 'items' }],
      transaction, lock: transaction.LOCK.UPDATE
    });
    if (!original) throw httpError(404, 'Current quotation not found.');
    if (original.status !== 'SUBMITTED') throw httpError(409, 'Only a submitted quotation can be revised.');
    if (new Date(original.invitation.response_deadline) <= new Date() || (original.invitation.rfq.quotation_deadline && new Date(original.invitation.rfq.quotation_deadline) <= new Date())) {
      throw httpError(409, 'The quotation deadline has passed.');
    }
    const priorRevision = await db.SupplierQuotations.findOne({ where: { invitation_id: original.invitation_id, revision_number: { [Op.gt]: 1 } }, transaction, lock: transaction.LOCK.UPDATE });
    if (priorRevision || Number(original.revision_number) !== 1) throw httpError(409, 'The one permitted supplier-initiated revision has already been used.');
    const lines = await validateQuotationLines(input.items, original.invitation.rfq.id, transaction);
    const revision = await db.SupplierQuotations.create({
      invitation_id: original.invitation_id,
      quotation_number: original.quotation_number,
      revision_number: original.revision_number + 1,
      is_current: false,
      submitted_by: supplierUser.id,
      submitted_at: null,
      valid_until: validity(input, original.valid_until),
      status: 'DRAFT',
      revision_reason: reason
    }, { transaction });
    await db.SupplierQuotationItems.bulkCreate(lines.map(line => ({ ...line, quotation_id: revision.id })), { transaction });
    return withDraftVersion(await db.SupplierQuotations.findByPk(revision.id, { include: [{ model: db.SupplierQuotationItems, as: 'items' }], transaction }));
  });
}

async function listSupplierQuotations(supplierOrganizationId) {
  const rows = await db.SupplierQuotations.findAll({
    include: [{ model: db.RFQSupplierInvitations, as: 'invitation', where: { supplier_organization_id: supplierOrganizationId }, required: true,
      include: [{ model: db.RFQs, as: 'rfq', attributes: ['id', 'rfq_number', 'title', 'quotation_deadline', 'status'] }] },
      { model: db.SupplierQuotationItems, as: 'items' }],
    order: [['created_at', 'DESC']]
  });
  return rows.map(withDraftVersion);
}

async function quotationVersions(quotationId, supplierOrganizationId) {
  const current = await db.SupplierQuotations.findOne({
    where: { id: positiveId(quotationId, 'Quotation ID') },
    include: [{ model: db.RFQSupplierInvitations, as: 'invitation', where: { supplier_organization_id: supplierOrganizationId }, required: true }]
  });
  if (!current) throw httpError(404, 'Quotation not found.');
  return db.SupplierQuotations.findAll({
    where: { invitation_id: current.invitation_id },
    include: [{ model: db.SupplierQuotationItems, as: 'items' }],
    order: [['revision_number', 'ASC']]
  });
}

async function listAssociationSupplierOffers(associationId, query = {}) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000000) {
    throw httpError(400, 'Page must be a positive integer.');
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw httpError(400, 'Limit must be an integer between 1 and 100.');
  }

  let search = '';
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || query.search.length > 180) {
      throw httpError(400, 'Search query must be at most 180 characters.');
    }
    search = query.search.trim().toLowerCase();
  }

  let status = null;
  if (query.status !== undefined && query.status !== '' && query.status !== 'all') {
    if (typeof query.status !== 'string' || query.status.length > 30) {
      throw httpError(400, 'Invalid status filter.');
    }
    status = query.status.trim().toUpperCase();
    if (status === 'DRAFT') {
      throw httpError(400, 'Draft quotations are not visible to association users.');
    }
  }

  const rfqId = query.rfqId !== undefined && query.rfqId !== ''
    ? positiveId(query.rfqId, 'RFQ ID')
    : null;

  const cycleIds = await associationCycleIds(associationId);
  if (!cycleIds.length) {
    return {
      items: [],
      pagination: { page, limit, total: 0, totalPages: 1 }
    };
  }

  const rows = await db.SupplierQuotations.findAll({
    where: {
      is_current: true,
      status: status || { [Op.ne]: 'DRAFT' }
    },
    include: [
      {
        model: db.RFQSupplierInvitations,
        as: 'invitation',
        required: true,
        ...(rfqId ? { where: { rfq_id: rfqId } } : {}),
        include: [
          {
            model: db.RFQs,
            as: 'rfq',
            required: true,
            where: { purchasing_cycle_id: { [Op.in]: cycleIds } },
            attributes: ['id', 'rfq_number', 'title', 'status']
          },
          {
            model: db.SupplierOrganizations,
            as: 'supplierOrganization',
            attributes: ['id', 'supplier_code', 'organization_name']
          }
        ]
      },
      {
        model: db.SupplierQuotationItems,
        as: 'items',
        attributes: ['id', 'offered_quantity', 'unit_price', 'currency_code']
      }
    ],
    order: [['submitted_at', 'DESC'], ['created_at', 'DESC']]
  });

  const mapped = rows.map(row => {
    const items = Array.isArray(row.items) ? row.items : [];
    let totalAmount = null;
    // A quotation preview has no approved fractional-cent rounding rule.
    // Return unavailable until all lines can be expressed exactly in cents.
    try {
      if (items.length && items.every(item => item.currency_code === 'LKR')) {
        const numerator = items.reduce((sum, item) => {
          const qty = typeof item.offered_quantity === 'number' && Number.isSafeInteger(item.offered_quantity)
            ? String(item.offered_quantity) : item.offered_quantity;
          const price = typeof item.unit_price === 'number' && Number.isSafeInteger(item.unit_price)
            ? String(item.unit_price) : item.unit_price;
          return sum + fixed.quantity(qty) * fixed.money(price);
        }, 0n);
        if (numerator % 1000n === 0n) totalAmount = fixed.format(numerator / 1000n, 2);
      }
    } catch (error) {
      if (error.statusCode !== 400) throw error;
    }
    return {
      id: row.id,
      reference: row.quotation_number || `QT-${row.id}`,
      rfqId: row.invitation?.rfq?.id || null,
      rfqReference: row.invitation?.rfq?.rfq_number || null,
      rfqTitle: row.invitation?.rfq?.title || null,
      supplierOrganizationId: row.invitation?.supplierOrganization?.id || null,
      supplierName: row.invitation?.supplierOrganization?.organization_name || null,
      submittedDate: row.submitted_at || row.created_at,
      totalAmount,
      currencyCode: items[0]?.currency_code ?? null,
      status: row.status
    };
  });

  const filtered = search
    ? mapped.filter(item =>
        [item.reference, item.rfqReference, item.rfqTitle, item.supplierName]
          .some(value => String(value || '').toLowerCase().includes(search))
      )
    : mapped;

  const total = filtered.length;
  const offset = (page - 1) * limit;
  return {
    items: filtered.slice(offset, offset + limit),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit))
    }
  };
}

module.exports = {
  listRfqs, createRfq, issueRfq, getAssociationRfq, listRfqQuotations, decideQuotation,
  listAssociationSupplierOffers,
  supplierRfqList, supplierRfqDetail, createOrUpdateDraft, submitQuotation,
  reviseQuotation, listSupplierQuotations, quotationVersions
};

