'use strict';

const bcrypt = require('bcryptjs');
const { Op, Transaction } = require('sequelize');
const db = require('../../models');

function httpError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function positiveId(value, label = 'Supplier ID') {
  const id = String(value ?? '');
  if (!/^[1-9]\d{0,19}$/.test(id) || BigInt(id) > 18446744073709551615n) {
    throw httpError(400, `A valid ${label} is required.`);
  }
  return id;
}

function parseListQuery(query = {}) {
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
    search = query.search.trim();
  }

  let statuses = null;
  if (query.status !== undefined && query.status !== '' && query.status !== 'all') {
    if (typeof query.status !== 'string' || query.status.length > 120) {
      throw httpError(400, 'Invalid status filter.');
    }
    statuses = query.status
      .split(',')
      .map(s => s.trim().toUpperCase())
      .filter(Boolean);
    if (!statuses.length || statuses.some(s => s.length > 30)) {
      throw httpError(400, 'Invalid status filter.');
    }
  }

  return { page, limit, offset: (page - 1) * limit, search, statuses };
}

function buildSupplierWhere({ search, statuses }) {
  const where = {};
  if (statuses) {
    where.status = statuses.length === 1 ? statuses[0] : { [Op.in]: statuses };
  }
  if (search) {
    const like = `%${search}%`;
    where[Op.or] = [
      { organization_name: { [Op.like]: like } },
      { supplier_code: { [Op.like]: like } },
      { registration_number: { [Op.like]: like } },
      { email: { [Op.like]: like } }
    ];
  }
  return where;
}

function primaryContactName(row) {
  const users = Array.isArray(row.users) ? row.users : [];
  if (!users.length) return null;
  const sorted = [...users].sort((a, b) => Number(a.id) - Number(b.id));
  return sorted[0]?.full_name || null;
}

function mapSupplierSummary(row) {
  return {
    id: row.id,
    supplierCode: row.supplier_code,
    name: row.organization_name,
    registrationNumber: row.registration_number,
    contactPerson: primaryContactName(row),
    email: row.email,
    phone: row.phone,
    address: row.address,
    status: row.status,
    createdAt: row.created_at
  };
}

function mapSupplierApplication(row) {
  return {
    ...mapSupplierSummary(row),
    submittedDate: row.created_at,
    reviewAllowed: String(row.status || '').toUpperCase() === 'PENDING_APPROVAL'
  };
}

function mapSupplierDetail(row) {
  const users = (Array.isArray(row.users) ? row.users : []).map(user => ({
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    userType: user.user_type,
    status: user.status,
    lastLoginAt: user.last_login_at
  }));

  const documents = (Array.isArray(row.documents) ? row.documents : []).map(doc => ({
    id: doc.id,
    documentType: doc.document_type,
    originalFileName: doc.original_file_name,
    mimeType: doc.mime_type,
    status: doc.status,
    createdAt: doc.created_at
  }));

  const approvalHistory = (Array.isArray(row.approvalHistory) ? row.approvalHistory : []).map(entry => ({
    id: entry.id,
    decision: entry.decision,
    remarks: entry.remarks,
    reviewedAt: entry.reviewed_at,
    reviewer: entry.reviewer
      ? {
          id: entry.reviewer.id,
          fullName: entry.reviewer.full_name,
          email: entry.reviewer.email
        }
      : null
  }));

  return {
    ...mapSupplierApplication(row),
    users,
    documents,
    approvalHistory
  };
}

async function listSuppliers(query) {
  const params = parseListQuery(query);
  const { rows, count } = await db.SupplierOrganizations.findAndCountAll({
    where: buildSupplierWhere(params),
    include: [
      {
        model: db.SupplierUsers,
        as: 'users',
        attributes: ['id', 'full_name', 'email', 'phone', 'user_type', 'status'],
        required: false
      }
    ],
    distinct: true,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit: params.limit,
    offset: params.offset
  });

  return {
    items: rows.map(mapSupplierSummary),
    pagination: {
      page: params.page,
      limit: params.limit,
      total: count,
      totalPages: Math.max(1, Math.ceil(count / params.limit))
    }
  };
}

async function listSupplierApplications(query) {
  const params = parseListQuery(query);
  const { rows, count } = await db.SupplierOrganizations.findAndCountAll({
    where: buildSupplierWhere(params),
    include: [
      {
        model: db.SupplierUsers,
        as: 'users',
        attributes: ['id', 'full_name', 'email', 'phone', 'user_type', 'status'],
        required: false
      }
    ],
    distinct: true,
    order: [['created_at', 'DESC'], ['id', 'DESC']],
    limit: params.limit,
    offset: params.offset
  });

  return {
    items: rows.map(mapSupplierApplication),
    pagination: {
      page: params.page,
      limit: params.limit,
      total: count,
      totalPages: Math.max(1, Math.ceil(count / params.limit))
    }
  };
}

async function findSupplierWithDetails(supplierId) {
  const id = positiveId(supplierId);
  const row = await db.SupplierOrganizations.findOne({
    where: { id },
    include: [
      {
        model: db.SupplierUsers,
        as: 'users',
        attributes: ['id', 'full_name', 'email', 'phone', 'user_type', 'status', 'last_login_at'],
        required: false
      },
      {
        model: db.SupplierDocuments,
        as: 'documents',
        attributes: ['id', 'document_type', 'original_file_name', 'mime_type', 'status', 'created_at'],
        required: false
      },
      {
        model: db.SupplierApprovalHistory,
        as: 'approvalHistory',
        attributes: ['id', 'decision', 'remarks', 'reviewed_at'],
        include: [
          {
            model: db.Users,
            as: 'reviewer',
            attributes: ['id', 'full_name', 'email'],
            required: false
          }
        ],
        required: false
      }
    ]
  });

  if (!row) {
    throw httpError(404, 'Supplier organization not found.');
  }

  return row;
}

async function getSupplierDetail(supplierId) {
  const row = await findSupplierWithDetails(supplierId);
  return mapSupplierDetail(row);
}

async function getSupplierApplicationDetail(supplierId) {
  const row = await findSupplierWithDetails(supplierId);
  return mapSupplierDetail(row);
}

async function reviewSupplierApplication(supplierId, input, actorUser) {
  const id = positiveId(supplierId, 'Supplier application ID');
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw httpError(400, 'A review request body is required.');
  }

  const allowedKeys = ['decision', 'remarks'];
  if (Object.keys(input).some(key => !allowedKeys.includes(key))) {
    throw httpError(400, 'Unexpected review fields.');
  }

  const rawDecision = typeof input.decision === 'string' ? input.decision.trim().toLowerCase() : '';
  if (!['approve', 'reject'].includes(rawDecision)) {
    throw httpError(400, 'Decision must be approve or reject.');
  }

  let remarks = null;
  if (input.remarks !== undefined && input.remarks !== null) {
    if (typeof input.remarks !== 'string') {
      throw httpError(400, 'Remarks must be text.');
    }
    const trimmed = input.remarks.trim();
    if (trimmed.length > 2000) {
      throw httpError(400, 'Remarks must be at most 2000 characters.');
    }
    remarks = trimmed || null;
  }

  const nextStatus = rawDecision === 'approve' ? 'APPROVED' : 'REJECTED';

  return db.sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
    async transaction => {
      const organization = await db.SupplierOrganizations.findOne({
        where: { id },
        transaction,
        lock: transaction.LOCK.UPDATE
      });

      if (!organization) {
        throw httpError(404, 'Supplier application not found.');
      }

      if (String(organization.status || '').toUpperCase() !== 'PENDING_APPROVAL') {
        throw httpError(409, 'Only pending supplier applications can be reviewed.');
      }

      await organization.update({ status: nextStatus }, { transaction });

      await db.SupplierApprovalHistory.create(
        {
          supplier_organization_id: organization.id,
          reviewed_by: actorUser.id,
          decision: nextStatus,
          remarks,
          reviewed_at: new Date()
        },
        { transaction }
      );

      return {
        id: organization.id,
        status: nextStatus,
        decision: nextStatus,
        remarks,
        reviewAllowed: false
      };
    }
  );
}

function optionalBoundedText(value, label, maxLength) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw httpError(400, `${label} must be text.`);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.length > maxLength) {
    throw httpError(400, `${label} must be at most ${maxLength} characters.`);
  }
  return trimmed;
}

function requiredBoundedText(value, label, maxLength) {
  const text = optionalBoundedText(value, label, maxLength);
  if (!text) {
    throw httpError(400, `${label} is required.`);
  }
  return text;
}

function normalizedEmail(value, label = 'Email') {
  const email = requiredBoundedText(value, label, 150).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, `A valid ${label.toLowerCase()} is required.`);
  }
  return email;
}

function validateCreateSupplierInput(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw httpError(400, 'A supplier onboarding request body is required.');
  }

  const allowedKeys = [
    'supplier_code',
    'organization_name',
    'registration_number',
    'email',
    'phone',
    'address',
    'contact_person',
    'user_email',
    'user_phone',
    'password'
  ];
  if (Object.keys(input).some(key => !allowedKeys.includes(key))) {
    throw httpError(400, 'Unexpected supplier onboarding fields.');
  }

  const supplierCode = requiredBoundedText(input.supplier_code, 'Supplier code', 30).toUpperCase();
  if (!/^[A-Z0-9._-]+$/.test(supplierCode)) {
    throw httpError(400, 'Supplier code may contain letters, numbers, dots, underscores, and hyphens only.');
  }

  const organizationName = requiredBoundedText(input.organization_name, 'Organization name', 180);
  const registrationNumber = optionalBoundedText(input.registration_number, 'Registration number', 100);
  const email = normalizedEmail(input.email, 'Organization email');
  const phone = requiredBoundedText(input.phone, 'Phone', 20);
  const address = optionalBoundedText(input.address, 'Address', 2000);
  const contactPerson = requiredBoundedText(input.contact_person, 'Contact person', 150);
  const userEmail = optionalBoundedText(input.user_email, 'Login email', 150)
    ? normalizedEmail(input.user_email, 'Login email')
    : email;
  const userPhone = optionalBoundedText(input.user_phone, 'Contact phone', 20) || phone;

  if (typeof input.password !== 'string' || input.password.length < 8 || input.password.length > 128) {
    throw httpError(400, 'Initial password must be between 8 and 128 characters.');
  }

  return {
    supplierCode,
    organizationName,
    registrationNumber,
    email,
    phone,
    address,
    contactPerson,
    userEmail,
    userPhone,
    password: input.password
  };
}

async function createSupplier(input, actorUser) {
  if (!actorUser?.id) {
    throw httpError(401, 'Authentication required.');
  }

  const payload = validateCreateSupplierInput(input);
  const passwordHash = await bcrypt.hash(payload.password, 12);
  const now = new Date();

  return db.sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED },
    async transaction => {
      const existingCode = await db.SupplierOrganizations.findOne({
        where: { supplier_code: payload.supplierCode },
        transaction
      });
      if (existingCode) {
        throw httpError(409, 'A supplier with this supplier code already exists.');
      }

      if (payload.registrationNumber) {
        const existingRegistration = await db.SupplierOrganizations.findOne({
          where: { registration_number: payload.registrationNumber },
          transaction
        });
        if (existingRegistration) {
          throw httpError(409, 'A supplier with this registration number already exists.');
        }
      }

      const existingUser = await db.SupplierUsers.findOne({
        where: { email: payload.userEmail },
        transaction
      });
      if (existingUser) {
        throw httpError(409, 'A supplier account with this login email already exists.');
      }

      const organization = await db.SupplierOrganizations.create(
        {
          supplier_code: payload.supplierCode,
          organization_name: payload.organizationName,
          registration_number: payload.registrationNumber,
          email: payload.email,
          phone: payload.phone,
          address: payload.address,
          status: 'APPROVED'
        },
        { transaction }
      );

      const supplierUser = await db.SupplierUsers.create(
        {
          supplier_organization_id: organization.id,
          full_name: payload.contactPerson,
          email: payload.userEmail,
          phone: payload.userPhone,
          password_hash: passwordHash,
          user_type: 'SUPPLIER_USER',
          status: 'ACTIVE',
          token_version: 1
        },
        { transaction }
      );

      await db.SupplierApprovalHistory.create(
        {
          supplier_organization_id: organization.id,
          reviewed_by: actorUser.id,
          decision: 'APPROVED',
          remarks: 'Onboarded by association administrator.',
          reviewed_at: now
        },
        { transaction }
      );

      return {
        ...mapSupplierDetail({
          ...organization.dataValues,
          id: organization.id,
          supplier_code: organization.supplier_code,
          organization_name: organization.organization_name,
          registration_number: organization.registration_number,
          email: organization.email,
          phone: organization.phone,
          address: organization.address,
          status: organization.status,
          created_at: organization.created_at || now,
          users: [
            {
              id: supplierUser.id,
              full_name: supplierUser.full_name,
              email: supplierUser.email,
              phone: supplierUser.phone,
              user_type: supplierUser.user_type,
              status: supplierUser.status,
              last_login_at: null
            }
          ],
          documents: [],
          approvalHistory: []
        })
      };
    }
  );
}

module.exports = {
  listSuppliers,
  getSupplierDetail,
  createSupplier,
  listSupplierApplications,
  getSupplierApplicationDetail,
  reviewSupplierApplication
};
