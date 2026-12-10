'use strict';

require('dotenv').config();

const db = require('../models');

const permissionDefinitions = [
  ['product_proposals.review', 'View and Review Product Proposals', 'Catalogue'],
  ['product_proposals.approve', 'Approve Product Proposals', 'Catalogue'],
  ['product_proposals.reject', 'Reject Product Proposals', 'Catalogue'],
  // Association administration
  ['association.view', 'View Association', 'Association'],
  ['association.update', 'Update Association', 'Association'],
  ['areas.view', 'View Areas', 'Organization'],
  ['areas.manage', 'Manage Areas', 'Organization'],
  ['shops.view', 'View Shops', 'Organization'],
  ['shops.manage', 'Manage Shops', 'Organization'],
  ['users.view', 'View Users', 'Identity'],
  ['users.manage', 'Manage Users', 'Identity'],
  ['roles.view', 'View Roles', 'Identity'],
  ['roles.assign', 'Assign User Roles', 'Identity'],
  ['settings.view', 'View Association Settings', 'Settings'],
  ['settings.manage', 'Manage Association Settings', 'Settings'],
  ['shop_closure.view', 'View Shop Closure Requests', 'Shop Closure'],
  ['shop_closure.final_approve', 'Give Final Shop Closure Approval', 'Shop Closure'],

  // Purchasing
  ['purchase_requests.view', 'View Purchase Requests', 'Purchasing'],
  ['purchase_requests.review', 'Review Purchase Requests', 'Purchasing'],
  ['purchase_requests.decide', 'Decide Purchase Request Changes', 'Purchasing'],
  ['consolidation.view', 'View Consolidation', 'Purchasing'],
  ['consolidation.manage', 'Manage Consolidation', 'Purchasing'],
  ['moq.evaluate', 'Evaluate Supplier MOQ', 'Purchasing'],
  ['rfq.view', 'View RFQs', 'RFQ'],
  ['rfq.manage', 'Create and Manage RFQs', 'RFQ'],
  ['quotations.view', 'View Supplier Quotations', 'RFQ'],
  ['quotations.select_supplier', 'Select Supplier Quotations', 'RFQ'],
  ['purchase_orders.view', 'View Purchase Orders', 'Purchase Orders'],
  ['purchase_orders.issue', 'Issue Purchase Orders', 'Purchase Orders'],
  ['supplier_invoice_eligibility.approve', 'Approve Supplier Invoice Eligibility', 'Delivery'],
  ['supplier_delivery_proof.read', 'Download Supplier Delivery Proof', 'Delivery'],
  ['purchase_orders.revise', 'Revise Purchase Orders', 'Purchase Orders'],
  ['delivery.view', 'View Delivery Schedules and Batches', 'Delivery'],
  ['delivery.schedule_decide', 'Approve or Reject Delivery Schedules', 'Delivery'],
  ['discrepancies.view', 'View Delivery Discrepancies', 'Delivery'],
  ['discrepancies.review', 'Review and Resolve Operational Discrepancies', 'Delivery'],
  ['delivery_exceptions.review', 'Review Delivery Exceptions', 'Delivery'],

  // Finance
  ['shop_advances.view', 'View Shop Advances', 'Finance'],
  ['shop_advances.excess.request', 'Request Shop Advance Excess Resolution', 'Finance'],
  ['shop_advances.excess.decide', 'Approve or Reject Shop Advance Excess Requests', 'Finance'],
  ['shop_advances.adjustment.apply', 'Apply Approved Shop Advance Adjustment to PO', 'Finance'],
  ['shop_advances.refund.execute', 'Execute Shop Advance Refund', 'Finance'],
  ['shop_advances.refund.verify', 'Verify Shop Advance Refund Completion', 'Finance'],
  ['shop_advances.committee_review', 'Record Committee Recommendation on Advance Excess', 'Finance'],
  ['shop_payments.view', 'View Shop Payments', 'Finance'],
  ['shop_payments.verify', 'Verify Shop Payments', 'Finance'],
  ['shop_payments.allocate', 'Allocate Verified Shop Payments', 'Finance'],
  ['shop_credits.view', 'View Shop Credits', 'Finance'],
  ['shop_credits.settle', 'Settle or Transfer Shop Credits', 'Finance'],
  ['supplier_invoices.view', 'View Supplier Invoices', 'Finance'],
  ['supplier_invoices.verify', 'Verify Supplier Invoices', 'Finance'],
  ['supplier_invoices.correct', 'Authorize Invoice Corrections', 'Finance'],
  ['supplier_payments.view', 'View Supplier Payments', 'Finance'],
  ['supplier_payments.manage', 'Manage Supplier Payments', 'Finance'],
  ['reconciliation.view', 'View Financial Reconciliation', 'Finance'],
  ['reconciliation.manage', 'Manage Financial Reconciliation', 'Finance'],
  ['transport_charges.view', 'View Transport Charges', 'Finance'],
  ['transport_charges.allocate', 'Allocate and Adjust Transport Charges', 'Finance'],

  // Committee – summaries only
  ['association.dashboard.read', 'View Association Dashboard', 'Reports'],
  ['purchasing.summary.read', 'View Purchasing Summaries', 'Reports'],
  ['finance.summary.read', 'View Financial Summaries', 'Reports'],

  // Shop Owner – all access must be restricted to assigned shop(s)
  ['shop.profile.read', 'View Own Shop Profile', 'Shop'],
  ['shop.requests.create', 'Create Shop Purchase Requests', 'Shop'],
  ['shop.requests.read', 'View Own Shop Purchase Requests', 'Shop'],
  ['shop.requests.update', 'Update Eligible Own Shop Requests', 'Shop'],
  ['shop.requests.cancel', 'Cancel Eligible Own Shop Requests', 'Shop'],
  ['shop.requests.change_request', 'Submit Purchase Request Change Requests', 'Shop'],
  ['shop.orders.read', 'View Own Shop Purchase Orders', 'Shop'],
  ['shop.receipts.create', 'Confirm Own Shop Goods Receipts', 'Shop'],
  ['shop.receipts.read', 'View Own Shop Receipts', 'Shop'],
  ['shop.receipts.correction_request', 'Request Receipt Corrections', 'Shop'],
  ['shop.payments.submit', 'Submit Own Shop Payment Evidence', 'Shop'],
  ['shop.payments.read', 'View Own Shop Payment Records', 'Shop'],
  ['shop.account.read', 'View Own Shop Account and Credit', 'Shop'],
  ['notifications.read', 'View Own Notifications', 'Common Services']
];

const rolePermissionMap = {
  ASSOCIATION_ADMIN: [
    'product_proposals.review',
    'product_proposals.approve',
    'product_proposals.reject',
    'association.view',
    'association.update',
    'areas.view',
    'areas.manage',
    'shops.view',
    'shops.manage',
    'users.view',
    'users.manage',
    'roles.view',
    'roles.assign',
    'settings.view',
    'settings.manage',
    'shop_closure.view',
    'shop_closure.final_approve',
    'association.dashboard.read'
  ],

  PURCHASING_OFFICER: [
    'association.view',
    'areas.view',
    'shops.view',
    'purchase_requests.view',
    'purchase_requests.review',
    'purchase_requests.decide',
    'consolidation.view',
    'consolidation.manage',
    'moq.evaluate',
    'rfq.view',
    'rfq.manage',
    'quotations.view',
    'quotations.select_supplier',
    'purchase_orders.view',
    'purchase_orders.issue',
    'purchase_orders.revise',
    'delivery.view',
    'delivery.schedule_decide',
    'discrepancies.view',
    'discrepancies.review',
    'delivery_exceptions.review',
    'supplier_invoice_eligibility.approve',
    'supplier_delivery_proof.read',
    'shop_closure.view',
    'purchasing.summary.read'
  ],

  FINANCE_OFFICER: [
    'association.view',
    'areas.view',
    'shops.view',
    'shop_advances.view',
    'shop_advances.excess.request',
    'shop_advances.excess.decide',
    'shop_advances.adjustment.apply',
    'shop_advances.refund.execute',
    'shop_advances.refund.verify',
    'shop_payments.view',
    'shop_payments.verify',
    'shop_payments.allocate',
    'shop_credits.view',
    'shop_credits.settle',
    'supplier_invoices.view',
    'supplier_invoices.verify',
    'supplier_invoices.correct',
    'supplier_payments.view',
    'supplier_payments.manage',
    'reconciliation.view',
    'reconciliation.manage',
    'transport_charges.view',
    'transport_charges.allocate',
    'shop_closure.view',
    'finance.summary.read'
  ],

  ASSOCIATION_COMMITTEE: [
    'association.dashboard.read',
    'purchasing.summary.read',
    'finance.summary.read',
    'shop_advances.view',
    'shop_advances.committee_review',
    'shop_closure.view'
  ],

  SHOP_OWNER: [
    'shop.profile.read',
    'shop.requests.create',
    'shop.requests.read',
    'shop.requests.update',
    'shop.requests.cancel',
    'shop.requests.change_request',
    'shop.orders.read',
    'shop.receipts.create',
    'shop.receipts.read',
    'shop.receipts.correction_request',
    'shop.payments.submit',
    'shop.payments.read',
    'shop.account.read',
    'notifications.read'
  ]
};

async function seed() {
  let transaction;

  try {
    transaction = await db.sequelize.transaction();

    const permissionRecords = {};

    // Create permission catalogue
    for (const [code, name, moduleName] of permissionDefinitions) {
      const [permission] = await db.Permissions.findOrCreate({
        where: { permission_code: code },
        defaults: {
          permission_name: name,
          module_name: moduleName,
          description: name
        },
        transaction
      });

      permissionRecords[code] = permission;
    }

    // Ensure all roles exist and are active
    const roleRecords = {};

    for (const roleCode of Object.keys(rolePermissionMap)) {
      const role = await db.Roles.findOne({
        where: {
          role_code: roleCode,
          status: 'ACTIVE'
        },
        transaction
      });

      if (!role) {
        throw new Error(`Required active role not found: ${roleCode}`);
      }

      roleRecords[roleCode] = role;
    }

    // Create role-permission links
    let linksCreated = 0;

    for (const [roleCode, permissionCodes] of Object.entries(rolePermissionMap)) {
      for (const permissionCode of permissionCodes) {
        const permission = permissionRecords[permissionCode];

        if (!permission) {
          throw new Error(`Permission definition missing: ${permissionCode}`);
        }

        const [, created] = await db.RolePermissions.findOrCreate({
          where: {
            role_id: roleRecords[roleCode].id,
            permission_id: permission.id
          },
          defaults: {
            role_id: roleRecords[roleCode].id,
            permission_id: permission.id
          },
          transaction
        });

        if (created) linksCreated++;
      }
    }

    // Security assertions: admin must not inherit purchasing/finance actions.
    const adminCodes = new Set(rolePermissionMap.ASSOCIATION_ADMIN);

    const forbiddenForAdmin = [
      'purchase_requests.review',
      'quotations.select_supplier',
      'purchase_orders.issue',
      'shop_payments.verify',
      'supplier_invoices.verify',
      'supplier_payments.manage',
      'reconciliation.manage'
    ];

    for (const code of forbiddenForAdmin) {
      if (adminCodes.has(code)) {
        throw new Error(`Security boundary violation: admin has ${code}`);
      }
    }

    await transaction.commit();
    transaction = null;

    console.log('\n======================================');
    console.log(' BUYLINK RBAC SEED COMPLETED');
    console.log('======================================');
    console.log('Permissions in catalogue:', permissionDefinitions.length);
    console.log('Role-permission links added:', linksCreated);

    for (const [roleCode, codes] of Object.entries(rolePermissionMap)) {
      console.log(`${roleCode}: ${codes.length} permissions`);
    }

    console.log('\nAdministrator purchasing/finance separation: VERIFIED');
    console.log('Existing permissions were not duplicated.');
    console.log('No database schema changes were made.');
    console.log('======================================\n');

  } catch (error) {
    if (transaction) {
      await transaction.rollback();
    }

    console.error('\nRBAC SEED FAILED:', error);
    process.exitCode = 1;
  } finally {
    await db.sequelize.close();
  }
}

seed();
