# BuyLink – Role Permissions

**Document:** 03-role-permissions.md  
**Project:** BuyLink – Cooperative Retail Purchasing & Association Intelligence Platform  
**Status:** Approved baseline permissions

## 1. Purpose

This document defines the responsibilities, permissions, access boundaries and restrictions for every BuyLink system role.

All three frontend applications and the centralized backend must follow this permission structure.

## 2. System Roles

BuyLink has the following roles:

1. Association Administrator
2. Purchasing Officer
3. Finance Officer
4. Committee Member
5. Supplier
6. Supplier User
7. Shop Owner

There is NO Super Admin role.

There is NO separate Delivery Coordinator role.

## 3. Association Administrator

**Application:** Association Administration Web Application

### Allowed Permissions

- Access administration dashboard.
- Manage association-level information.
- Create and manage areas.
- Create and manage shops.
- Create and manage association user accounts.
- Assign authorized system roles.
- Activate and deactivate eligible accounts.
- Review supplier registrations.
- Approve or reject supplier registrations.
- Create central product categories.
- Create central product records.
- Edit central product information.
- Manage product codes and catalogue information through authorized system operations.
- View purchasing activities.
- Monitor purchasing cycles.
- View RFQs, quotations and purchase orders.
- Monitor deliveries and discrepancies.
- View operational reports.
- View audit and activity information.

### Restrictions

- Cannot act as Purchasing Officer without separately assigned permission.
- Cannot independently perform Finance Officer transactions.
- Cannot release supplier payments solely through administrator access.
- Cannot bypass purchasing or financial authorization rules.
- Cannot modify immutable audit history.

## 4. Purchasing Officer

**Application:** Association Administration Web Application

### Allowed Permissions

- Access Purchasing Dashboard.
- View participating shop purchase requests.
- Accept eligible purchase requests.
- Manage purchasing cycles according to assigned authority.
- Consolidate shop purchase requirements.
- Perform consolidated MOQ validation.
- Prepare RFQs.
- Send RFQs to approved suppliers.
- View and compare received quotations.
- Evaluate supplier quotations.
- Select suppliers.
- Record mandatory supplier-selection justification.
- Create and manage Master Purchase Orders within authorized rules.
- Maintain shop-wise PO allocations.
- Monitor supplier PO acknowledgement.
- Monitor delivery progress.
- Verify operational delivery discrepancies.
- Review supplier responses to discrepancies.
- Initiate authorized PO amendments.
- View purchasing reports.

### Restrictions

- Cannot independently release supplier payments.
- Cannot perform Finance Officer payment verification.
- Cannot modify supplier quotations.
- Cannot independently change central product catalogue records unless separately authorized.
- Cannot approve their own unauthorized financial adjustments.

## 5. Finance Officer

**Application:** Association Administration Web Application

### Allowed Permissions

- Access Finance Dashboard.
- View eligible shop payment obligations.
- Record shop advance payments.
- Verify shop advance payments.
- Manage supplier advance payments.
- Verify supplier invoices.
- Record supplier advance releases.
- Calculate eligible outstanding supplier balances.
- Process authorized final payments.
- Record financial adjustments.
- Maintain payment transaction records.
- View payment history.
- Generate financial reports.
- Monitor outstanding financial obligations.

### Restrictions

- Cannot independently select suppliers.
- Cannot modify purchasing requirements.
- Cannot independently change approved PO quantities.
- Cannot modify central product catalogue records.
- Cannot approve their own unauthorized purchasing decisions.
- Cannot bypass operational discrepancy verification.

## 6. Committee Member

**Application:** Association Administration Web Application

**Access Type:** Read-only governance oversight.

### Allowed Permissions

- Access Committee Dashboard.
- View purchasing cycle information.
- View consolidated purchasing information.
- View RFQ information.
- View supplier-selection decisions and justifications.
- View relevant quotation information.
- View Master Purchase Orders.
- View delivery monitoring information.
- View discrepancy records.
- View financial summaries and authorized financial reports.
- View relevant audit and activity information.

### Restrictions

- Cannot create, edit or delete purchasing records.
- Cannot approve or reject supplier registrations.
- Cannot select suppliers.
- Cannot approve quotations.
- Cannot create or modify purchase orders.
- Cannot approve financial transactions.
- Cannot release payments.
- Cannot modify user roles.
- Cannot modify central product catalogue records.

Committee access must remain read-only.

## 7. Supplier

**Application:** Supplier Web Application

### Allowed Permissions

- Register as a supplier.
- View registration status.
- Manage own supplier profile within permitted fields.
- View available central catalogue products.
- Select existing products for quotation.
- Update own product availability information.
- View RFQs specifically invited to the supplier.
- Prepare and submit quotations.
- Edit quotations within permitted conditions.
- View own quotation history.
- View own purchase orders.
- Acknowledge assigned purchase orders.
- View shop-wise delivery instructions.
- Manage own delivery activities.
- Update delivery status.
- Submit delivery proof.
- View and respond to assigned discrepancies.
- Submit supplier invoices.
- View own payment information and payment history.

### Restrictions

- Cannot approve own registration.
- Cannot create central catalogue products.
- Cannot modify central product names, categories, codes or images.
- Cannot access other suppliers' quotations.
- Cannot modify RFQ requested quantities.
- Cannot independently modify approved PO quantities or allocations.
- Cannot confirm receipt on behalf of a Shop Owner.
- Cannot independently close disputes.
- Cannot release supplier payments.

## 8. Supplier User

**Application:** Supplier Web Application

Supplier Users operate under their associated supplier account.

### Allowed Permissions

- Access the supplier account according to assigned permissions.
- View permitted supplier information.
- Perform assigned RFQ, quotation, PO or delivery operations.
- View authorized supplier notifications.

### Restrictions

- Cannot access another supplier's information.
- Cannot independently elevate permissions.
- Cannot access administrative association functions.
- Cannot perform financial or supplier-management operations unless specifically authorized.

Supplier User permissions must be explicitly assigned and enforced by the backend.

## 9. Shop Owner

**Application:** Shop Owner Mobile Application

Shop Owner business permissions require exactly one valid active purchasing shop. An account created before assignment, or whose sole assignment was revoked, is PENDING and NON-OPERATIONAL for these permissions. A second active purchasing shop is prohibited. This rule preserves separately authorized Area Representative, Association Admin, Purchasing Officer, and Finance Officer scopes. Combined-role policy remains pending.

### Allowed Permissions

- Log in to the Shop Owner application.
- View own shop profile.
- View and edit permitted personal information.
- Browse the central product catalogue.
- Search and filter products.
- View purchasing cycles.
- Create one purchase request per purchasing cycle.
- Submit purchase requests.
- Edit submitted requests before Purchasing Officer acceptance.
- Cancel submitted requests before Purchasing Officer acceptance.
- View own purchase request history.
- View relevant consolidated demand and MOQ information.
- View own PO allocations.
- View supplier-selection updates.
- View own delivery information.
- Confirm product-wise and quantity-wise delivery receipts.
- Report damaged, missing or incorrect products.
- View own payment obligations.
- View own payment history.
- Receive relevant notifications.

### Restrictions

- Cannot access another shop's private records, switch shops, or aggregate personal purchasing activity across shops.
- Cannot edit or cancel accepted purchase requests.
- Cannot modify consolidated demand.
- Cannot modify MOQ information.
- Cannot select or approve suppliers.
- Cannot vote on supplier selection.
- Cannot modify Master Purchase Orders.
- Cannot confirm another shop's delivery.
- Cannot modify supplier invoices or payment records.

## 10. Application Access Matrix

| Feature | Admin | Purchasing | Finance | Committee | Supplier | Shop Owner |
|---|---|---|---|---|---|---|
| User management | Yes | No | No | View | No | No |
| Supplier approval | Yes | View | View | View | No | No |
| Product catalogue management | Yes | View | View | View | No | No |
| Purchasing requests | View | Manage | View | View | No | Own |
| Consolidation | View | Manage | View | View | No | View |
| RFQ creation | No | Manage | View | View | No | No |
| Quotation submission | No | View | No | View | Own | No |
| Supplier selection | No | Manage | View | View | No | No |
| Purchase orders | View | Manage | View | View | Own | Own allocation |
| Delivery updates | Monitor | Monitor | View | View | Own | No |
| Receipt confirmation | View | Monitor | View | View | No | Own |
| Discrepancy verification | View | Manage | Financial review | View | Respond | Report |
| Invoice verification | No | View | Manage | View | Submit | No |
| Supplier payment | No | View | Manage | View | View own | No |
| Financial reports | View | View | Manage | View | Own | Own |

**Note:** The matrix represents baseline access. Exact actions, data scopes and approval conditions must also be enforced by backend authorization.

## 10A. Operational Authority Matrix (Approved 2026-12-02)

- **Purchasing Officer** owns purchasing-related operational decisions (`PD-008` proposals, `PD-009` MOQ negotiation, `PD-010` shop exclusion decision, `PD-018` PO amendment/cancellation initiation, `PD-020` delivery exception next action). Do not introduce unnecessary Association Admin approvals into purchasing operations.
- **Shop Owner** consent is mandatory where `PD-008` requires it (and Shops may edit their own requests via existing Edit Request functionality).
- **Supplier** written consent is mandatory where `PD-009` (MOQ exception) and `PD-018` (post-acceptance PO amendment/cancellation) require it.
- **Finance Officer** verifies and executes financial operations (`PD-024`, `PD-026`, `PD-027`, `PD-029`, `PD-030`) within approved permissions.
- **Customer Association's Authorized Approver** approves financial adjustments, credits, and refunds (`PD-029`) according to its configured governance and thresholds *(exact approver roles and thresholds remain OPEN / PENDING)*.
- **Software Developer / Product Owner** is **not** a real-world customer Association transaction approver.
- **Association Admin, Committee, Finance Officer, and Purchasing Officer** permissions must remain distinct and least-privilege.

## 10B. Report Export & Access Policy Matrix (Approved 2026-12-02, PD-037)

**Approved Export Formats:** PDF (official reports), Excel (analysis), CSV (raw data export).  
**Mandatory Redaction:** Passwords, password hashes, authentication tokens, credentials, and sensitive security metadata must never be exposed. Bank account and personal sensitive information must be masked or excluded as appropriate. Role-based access and ownership restrictions must be enforced by the backend, not merely by frontend visibility.

| Role | Approved Scope | Alignment / Discrepancy Note vs. Current Seeded Permissions |
|---|---|---|
| Association Admin | Association-wide reports within permitted role scope | Seeded with `association.dashboard.read`; lacks `purchasing.summary.read` and `finance.summary.read` (`seed-rbac-permissions.js`). |
| Purchasing Officer | Purchasing, PO, Supplier and delivery reports | Seeded with `purchasing.summary.read`, `rfq.view`, `quotations.view`, `purchase_orders.view`, `delivery.view`. |
| Finance Officer | Financial, invoice, payment and settlement reports | Seeded with `finance.summary.read`, `supplier_invoices.view`, `supplier_payments.view`, `reconciliation.view`, `shop_advances.view`. |
| Association Committee | Summary-only financial reports | Seeded with `association.dashboard.read`, `purchasing.summary.read`, `finance.summary.read`. |
| Shop Owner | Own Shop records only | Seeded with `shop.requests.read`, `shop.orders.read`, `shop.receipts.read`, `shop.payments.read`, `shop.account.read`. |
| Supplier | Own Supplier records only | Scoped by `req.supplierUser.supplier_organization_id` across `/supplier/*` endpoints. |

*Note:* Discrepancies between approved export scopes and existing seeded permissions are documented here for future permission batches; no permissions were altered in this documentation batch.

## 11. Common Security Rules

1. Authentication must be centralized.
2. Authorization must be enforced by the backend.
3. Frontend route protection alone is insufficient.
4. Every API must validate the authenticated user's permissions.
5. Shop Owners can access only their own shop data.
6. Suppliers can access only their own supplier data.
7. Committee Members must have read-only access.
8. Users cannot assign themselves additional permissions.
9. Sensitive financial operations must be restricted to authorized Finance Officers.
10. Important permission changes must be recorded in audit logs.

## 12. Pending Permission Decisions

The following require further technical specification:

1. Whether one user can hold multiple roles.
2. Exact Supplier User sub-role definitions.
3. Whether Purchasing Officer and Finance Officer accounts can be assigned to multiple users.
4. Detailed restrictions for account deactivation during active transactions.
5. Exact permissions for Association Administrator profile and association settings.

Until approved, developers must not invent these permission rules.

## 13. Document Authority

This document is the shared role and permission reference for all BuyLink applications.

All developers must follow these rules.

Changes to shared permissions require Jebahar's approval and must be documented before implementation.