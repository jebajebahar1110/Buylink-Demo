# BuyLink – Business Rules

**Document:** 02-business-rules.md  
**Project:** BuyLink – Cooperative Retail Purchasing & Association Intelligence Platform  
**Status:** Approved baseline rules and identified pending decisions

## 1. General System Rules

1. BuyLink operates under one Association.
2. One centralized backend serves all three applications.
3. One centralized MySQL database stores all system records.
4. All frontend applications communicate through REST APIs.
5. No frontend application can directly access MySQL.
6. All users must operate according to their assigned roles and permissions.
7. All important business transactions must maintain an audit history.

## 2. User and Role Rules

1. There is no Super Admin role.
2. Association Administrator manages association-level administration.
3. Purchasing Officer manages procurement operations.
4. Finance Officer manages financial operations.
5. Committee Members have read-only governance access.
6. Suppliers manage their own supplier-related information.
7. One Shop Owner account represents one shop and one purchasing identity. It must have exactly one valid active purchasing shop to perform Shop Owner business operations.
8. Users cannot independently assign or elevate their own permissions.
9. Role changes must be recorded in the audit history.

### Shop Owner provisioning

- An administrator may create a Shop Owner account before assigning a shop. It remains PENDING and NON-OPERATIONAL for Shop Owner business operations until exactly one valid active shop is assigned.
- Assigning that shop makes the account operational. Revoking the sole assignment returns it to PENDING and NON-OPERATIONAL until a valid assignment is made.
- Reject a second active purchasing shop. The account cannot switch shops or aggregate its own purchasing activity across shops. Never select the first element of `shopIds` as a fallback.
- This rule applies to Shop Owner purchasing scope. Preserve the shared user–shop relationship and independently authorized Area Representative, Association Admin, Purchasing Officer, and Finance Officer scopes. Association-wide consolidation and supplier dispatch across shop allocations remain supported. Supplier accounts are outside this rule.

## 3. Supplier Management Rules

1. Suppliers must complete registration.
2. Association Administrator reviews supplier registrations.
3. Only approved suppliers can participate in operational purchasing activities.
4. Suppliers can manage their own business profile within permitted fields.
5. Suppliers can update their own availability information.
6. Suppliers cannot approve themselves.
7. Suppliers cannot view other suppliers' private quotations or information.
8. Suppliers cannot independently change approved purchase order quantities or shop allocations.

## 4. Central Product Catalogue Rules

1. BuyLink maintains one centralized product catalogue.
2. Association Administrator exclusively manages central product records.
3. Every distinct brand, size and packaging combination must have a separate product record.
4. Product codes are system-generated and unique.
5. Products must have their relevant category, brand, size and packaging information.
6. Suppliers cannot create central catalogue products.
7. Suppliers cannot modify central product names, categories, codes or images.
8. Suppliers can view existing catalogue products.
9. Suppliers can select existing products when preparing quotations.
10. Shop Owners can browse and view available catalogue products.

## 5. Purchasing Cycle Rules

1. Purchasing Officer manages purchasing cycles.
2. A purchasing cycle defines the period during which shops can submit purchasing requirements.
3. Shop Owners can view available purchasing cycles.
4. Shop Owners can submit purchase requests during the permitted cycle.
5. Each shop can submit one purchase request per purchasing cycle.
6. A submitted request can be edited or cancelled only before Purchasing Officer acceptance.
7. Once accepted by the Purchasing Officer, the request becomes locked against Shop Owner editing and cancellation.

## 6. Purchase Request Rules

1. Purchase requests must belong to an authorized shop.
2. Each requested product must exist in the central product catalogue.
3. Requested quantities must be valid positive quantities.
4. Shop Owners can view their own requests and request history.
5. Shop Owners cannot view or modify another shop's private requests.
6. Shop Owners cannot independently approve consolidated demand.
7. Purchasing Officer manages request acceptance and consolidation.

## 7. Consolidation and MOQ Rules

1. Purchasing Officer consolidates purchase requirements from participating shops.
2. Consolidation is performed at the relevant purchasing and product level.
3. MOQ is evaluated against consolidated demand, not individual shop requests.
4. Individual shop purchase requests are not subject to independent MOQ enforcement.
5. Shop Owners can view relevant consolidated demand and MOQ information.
6. Shop Owners cannot modify consolidated quantities.
7. Purchasing Officer is responsible for consolidation and MOQ decisions.

## 8. RFQ Rules

1. Purchasing Officer prepares RFQs using consolidated purchasing requirements.
2. RFQs may be sent to multiple approved suppliers.
3. Suppliers can view only RFQs specifically invited to them.
4. Suppliers must submit quotations within the applicable deadline.
5. RFQs must identify the requested products and quantities.
6. Suppliers can provide their offered quantities and prices.
7. Suppliers can provide applicable taxes, discounts, delivery charges and delivery terms.
8. Suppliers cannot change the original requested quantities.
9. Each supplier can access only its own quotation information.

## 9. Quotation Rules

1. Suppliers prepare and submit quotations against invited RFQs.
2. Offered quantities must be explicitly recorded.
3. Quotations must contain relevant product pricing and applicable commercial terms.
4. Quotation revisions must preserve the required history.
5. Purchasing Officer evaluates and compares supplier quotations.
6. Shop Owners cannot select or approve suppliers.
7. Committee Members can monitor purchasing decisions through read-only access.

## 10. Supplier Selection Rules

1. Purchasing Officer has authority to select the supplier.
2. Purchasing Officer evaluates quotations before selection.
3. Supplier selection justification is mandatory.
4. Supplier selection must be recorded in the system.
5. Shop Owners cannot vote, approve or reject supplier selections.
6. Committee Members cannot perform operational supplier-selection approvals.
7. Supplier selection information can be communicated to relevant users through the system.

## 11. Purchase Order Rules

1. The purchasing process produces a Master Purchase Order.
2. The Master PO includes product-wise quantities.
3. The Master PO must maintain shop-wise product allocations.
4. Suppliers can view and acknowledge their assigned purchase orders.
5. Suppliers cannot independently change approved quantities.
6. Suppliers cannot independently modify shop allocations.
7. Purchase order amendments must follow an authorized process.
8. Relevant changes must maintain an audit history.

## 12. Advance Payment Rules

1. The agreed shop advance rate is 30%.
2. The shop advance is calculated based on eligible allocated product value.
3. Finance Officer manages advance collection and verification.
4. Supplier advance release is handled by Finance Officer after the required checks.
5. Purchasing Officer does not independently release financial payments.
6. Financial transactions must be recorded and auditable.
7. A shop that fails to pay its required advance may be excluded from the purchasing allocation according to the authorized process.
8. Any resulting change to consolidated quantities, MOQ and purchase orders requires the appropriate operational checks and authorization.

## 13. Delivery Rules

1. Suppliers are responsible for arranging and managing deliveries.
2. Products are delivered directly to the respective shops.
3. BuyLink does not operate a centralized warehouse.
4. Deliveries must be tracked against the relevant purchase order and shop allocation.
5. Each shop allocation can have a maximum of two delivery batches.
6. The second delivery batch must complete the outstanding allocated quantity.
7. A third delivery batch is not permitted under the normal workflow.
8. Shop Owners must confirm received products product-wise and quantity-wise.
9. Shop Owners can report damaged, missing or incorrect products.
10. Supplier delivery proof does not replace Shop Owner receipt confirmation.
11. Delivery issues must be recorded and verified.
12. Incomplete second-batch delivery requires an exception review.

## 14. Discrepancy Rules

1. Shop Owners can report delivery discrepancies.
2. Discrepancies must identify the affected product and quantity.
3. Suppliers can respond to reported discrepancies.
4. Purchasing Officer verifies operational delivery issues.
5. Finance Officer handles authorized financial adjustments.
6. Suppliers cannot independently close disputes.
7. All discrepancy decisions must maintain an audit history.

## 15. Invoice and Final Payment Rules

1. Suppliers submit invoices through the Supplier Web Application.
2. Finance Officer verifies supplier invoices.
3. Supplier payment information must be recorded.
4. Final payment is subject to verified delivery quantities and approved adjustments.
5. Damaged, missing or otherwise disputed quantities must be considered during financial reconciliation.
6. Shop Owners can view their own payment obligations and payment history.
7. Suppliers can view their own payment information and history.
8. Only authorized financial users can perform financial verification and payment operations.

## 16. Notification Rules

1. Notifications must be generated for relevant business events.
2. Users must receive notifications appropriate to their roles.
3. Notifications must not expose another user's restricted information.
4. Notifications must not independently authorize business transactions.
5. Notification delivery failure must not invalidate an otherwise successful business transaction.

## 17. Audit and Security Rules

1. Important business operations must be auditable.
2. Audit records must identify the relevant user and action.
3. Audit history must preserve previous important transaction information.
4. Financial records must maintain transaction integrity.
5. Users must access only authorized information.
6. Backend authorization must enforce role permissions.
7. Sensitive credentials and secrets must not be committed to GitHub.
8. All financial amounts must use appropriate decimal database types.

## 18. Centralized SLA and Timeout Matrix (Approved 2026-12-02)

All durations below are in **calendar hours** or **calendar days**. Where an exact escalation recipient or escalation action is not approved, it is marked as **Requires Configuration** (do not invent an escalation recipient).

| Workflow | SLA | Timeout Behaviour | Escalation Recipient / Policy |
|---|---:|---|---|
| PD-008 Shop Owner response | 24 calendar hours | Proposal expires; original quantity remains unchanged | N/A (proposal expires) |
| PD-009 MOQ negotiation | 24 calendar hours | No automatic acceptance; Purchasing Officer proceeds with next action | N/A |
| PD-010 Initial advance deadline | 24 calendar hours | Send reminder + 24-calendar-hour grace period | Automated reminder to Shop |
| PD-010 Grace period | 24 calendar hours | Issue final warning + another 24 calendar hours | Automated warning to Shop |
| PD-010 Final warning | 24 calendar hours | Purchasing Officer may exclude Shop (no automatic exclusion) | Purchasing Officer decision |
| PD-018 Supplier response | 24 calendar hours | Proposal remains pending; original PO terms continue | Requires Configuration |
| PD-020 Delivery next action | 24 calendar hours | Escalation notification triggered | Requires Configuration |
| PD-023/024 Advance verification | 24 calendar hours | Reminder/escalation; never automatic PAID | Requires Configuration |
| PD-027 Invoice clarification | 24 calendar hours | Reminder/escalation; disputed amount remains on hold | Requires Configuration |
| PD-030 Final settlement | 7 calendar days | Record overdue settlement for escalation according to configured policy | Requires Configuration |

## 19. Pending Business Decisions

The following details require further specification before implementation:

1. Exact quotation revision and withdrawal conditions.
2. Exact supplier acknowledgement deadline and rejection conditions.
3. Exact PO amendment approval workflow.
4. Delivery charge allocation and rounding rules.
5. Exact exception handling when the second delivery batch is incomplete.
6. Refund and payment reversal procedures.
7. Supported payment methods and payment gateway/bank integration.
8. Exact invoice verification and dispute resolution conditions.
9. File upload size and format restrictions.
10. Detailed account recovery and session expiration policies.

These must not be independently invented by frontend or backend developers.

## 20. Document Authority

This document is the shared business-rule reference for all BuyLink applications.

All four developers must follow these rules.

Any proposed changes must be documented and reviewed by Jebahar before implementation.

Approved changes must be reflected in this document and communicated to the entire team.