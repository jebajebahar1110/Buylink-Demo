# 04 – Complete Workflows

**Project:** BuyLink – Cooperative Retail Purchasing & Association Intelligence Platform  
**Status:** Working baseline – subject to team review and approval  
**Owner:** Jebahar (central coordination); each module owner reviews their assigned workflows

> This document describes the agreed baseline workflows. Items marked **Pending Decision** must not be implemented as confirmed rules until the team approves them.

## 1. User and Access Setup

1. Association Administrator creates or activates user accounts.
2. Administrator assigns the appropriate role and association/shop/supplier scope.
3. User signs in through the relevant application.
4. Backend authenticates the user and checks role permissions and data scope on every protected request.
5. Disabled or unauthorized users cannot access protected functions.

**Shop Owner provisioning:** An administrator may create the account before assignment. It remains PENDING and NON-OPERATIONAL for Shop Owner operations until exactly one valid active purchasing shop is assigned. The backend must reject a second active purchasing shop. Revoking the sole assignment returns the account to PENDING and NON-OPERATIONAL until reassigned. This administrative lifecycle provides no Shop Owner shop switching.

**Pending decisions:** Provisioning transaction and API details, legacy assignment resolution, and whether one person may hold multiple roles and how those roles are used. Existing independently authorized officer and Area Representative scopes remain in place.

## 2. Supplier Registration and Approval

1. Supplier submits registration details through the supplier application or an administrator-assisted process.
2. Supplier account remains pending until reviewed.
3. Association Administrator reviews the submitted details.
4. Administrator approves or rejects the supplier and records the decision.
5. Approved suppliers become eligible for purchasing RFQs.
6. Rejected or inactive suppliers cannot participate in new RFQs.

**Pending Decision:** Required registration documents, re-submission process, approval stages and supplier deactivation rules.

## 3. Central Product Catalogue

1. Association Administrator creates a product in the centralized catalogue.
2. Each distinct brand, size and packaging combination is represented as a separate product record.
3. Backend generates a unique product code.
4. Administrator maintains product details and active/inactive status.
5. Suppliers browse the central catalogue and maintain their own availability against catalogue products.
6. Suppliers select existing catalogue products when preparing quotations.
7. Suppliers cannot create or edit central catalogue product records.

## 4. Purchasing Cycle and Shop Purchase Request

1. Purchasing Officer opens or announces a purchasing cycle.
2. Shop Owner views active catalogue products and creates one purchase request for their shop for that cycle.
3. Shop Owner enters requested product quantities and submits the request.
4. Backend validates the shop, cycle, product status and request data.
5. Before Purchasing Officer acceptance, Shop Owner may edit or cancel the submitted request.
6. Once the Purchasing Officer accepts the request, it is locked against Shop Owner edits and cancellation.
7. Purchasing Officer reviews submitted requests for the cycle.

**Confirmed baseline:** One purchase request per shop per purchasing cycle.  
**Pending Decision:** Whether a rejected request can be resubmitted in the same cycle and how a late shop is handled.

## 5. Consolidation and MOQ Check

1. Purchasing Officer reviews accepted shop requests.
2. Backend or authorized workflow consolidates requested quantities by catalogue product across participating shops.
3. Purchasing Officer checks consolidated quantities against applicable supplier MOQ requirements.
4. If the consolidated quantity does not satisfy MOQ, Purchasing Officer reviews the available options and records the decision.
5. Purchasing Officer confirms the consolidated requirement before RFQ creation.

**Confirmed baseline:** MOQ is checked after consolidation, not separately against each shop request.  
**Pending Decision:** Who may authorize quantity changes, how affected shops are notified, and what happens when MOQ cannot be met.

## 6. RFQ Creation and Supplier Invitation

1. Purchasing Officer creates an RFQ from the approved consolidated requirement.
2. RFQ contains the required products, quantities, response deadline and relevant commercial/delivery information.
3. Purchasing Officer selects multiple approved suppliers to invite.
4. Backend makes each supplier's RFQ visible only to that supplier.
5. Suppliers receive an in-app notification or other approved notification.
6. Purchasing Officer monitors responses and deadlines.

**Pending Decision:** RFQ amendment, extension, cancellation and supplier invitation limits.

## 7. Supplier Quotation Submission

1. Supplier opens an RFQ addressed to that supplier.
2. Supplier reviews requested products and quantities.
3. Supplier submits offered quantities, unit prices, taxes, discounts, delivery charges, terms and other required quotation details.
4. Backend validates quotation values and records submission time and supplier identity.
5. Supplier can view and manage only its own quotations.
6. Purchasing Officer reviews received quotations.

**Pending Decision:** Whether suppliers may revise or withdraw quotations before the deadline, and whether late quotations are accepted.

## 8. Quotation Comparison and Supplier Selection

1. Purchasing Officer compares quotations using price, offered quantity, taxes, discounts, delivery charges, terms and other approved criteria.
2. Purchasing Officer selects the supplier or suppliers according to the approved procurement approach.
3. A selection justification is mandatory and stored for audit.
4. Committee members may inspect the relevant records in read-only mode.
5. Shop Owners do not vote on or approve supplier selection.
6. Backend records the selected supplier and selection decision.

**Pending Decision:** Whether one RFQ can be split across suppliers and the formal tie-breaker/selection criteria.

## 9. Master Purchase Order and Shop Allocations

1. Purchasing Officer creates a Master Purchase Order from the approved supplier selection.
2. Master PO contains product-wise ordered quantities and commercial terms.
3. Purchasing Officer records shop-wise allocations for the ordered products.
4. Backend validates that allocations do not exceed the approved PO quantity.
5. PO is issued to the supplier.
6. Relevant Shop Owners can view their own allocations; supplier can view its own PO.
7. Changes after PO issue must follow an approved amendment process.

**Pending Decision:** PO amendment, cancellation, partial supplier acceptance and allocation change authorization.

## 10. Shop Advance Collection and Supplier Advance

1. Finance Officer calculates each shop's 30% advance based on its eligible allocated product value.
2. Shop Owner is informed of the amount due and payment instructions.
3. Finance Officer records and verifies the shop advance.
4. Shops that fail to pay the required advance may be excluded from the purchasing arrangement, subject to the approved exception process.
5. Finance Officer calculates and records the supplier advance according to the approved payment arrangement.
6. Purchasing Officer does not release or authorize financial payments solely by virtue of the Purchasing Officer role.

**Pending Decision:** Advance calculation base, payment methods, due dates, refunds, reversals and who authorizes supplier advance disbursement.

## 11. Supplier Delivery – Maximum Two Batches

1. Supplier plans delivery against the Master PO and shop-wise allocations.
2. Supplier delivers directly to each shop; there is no central warehouse.
3. A shop allocation may be delivered in no more than two normal delivery batches.
4. The second batch must complete the outstanding allocated quantity.
5. Supplier records delivery details and supporting evidence.
6. Shop Owner checks the delivered products and quantities.
7. Supplier proof does not replace Shop Owner receipt confirmation.
8. A third normal batch is not permitted.
9. If the second batch is incomplete, the case requires exception review before further action.

**Pending Decision:** Who approves an exception, the permitted exception outcomes and how delivery deadlines are handled.

## 12. Shop Receipt Confirmation and Discrepancy

1. Shop Owner checks each delivered product and quantity.
2. Shop Owner confirms accepted quantities or reports a discrepancy for affected products.
3. Discrepancy details and evidence are recorded where applicable.
4. Purchasing Officer reviews operational discrepancies such as shortages, wrong products or delivery issues.
5. Finance Officer handles authorized financial adjustments after the operational outcome is established.
6. Supplier may respond to a discrepancy relating to its own delivery.
7. Discrepancy closure and any financial effect are recorded for audit.

**Pending Decision:** Dispute response deadlines, escalation path, evidence requirements and final authority for unresolved disputes.

## 13. Final Invoice and Supplier Settlement

1. Supplier submits the final invoice or settlement information.
2. Relevant delivery and Shop Owner receipt confirmations are reviewed.
3. Purchasing Officer verifies operational completion and unresolved delivery discrepancies.
4. Finance Officer verifies financial values, approved adjustments and credits.
5. Final payable is calculated from verified quantities and approved commercial terms.
6. Supplier advance already paid and approved credits/adjustments are deducted.
7. Finance Officer records the final balance and authorized payment.
8. Payment and settlement records remain auditable.

**Pending Decision:** Invoice dispute workflow, tax treatment, rounding, payment authorization limits and settlement deadline.

## 14. Monitoring, Reports and Audit

- Association Administrator monitors association operations and maintains permitted master data.
- Purchasing Officer monitors cycles, requests, consolidation, RFQs, quotations, POs and deliveries.
- Finance Officer monitors advances, invoices, balances and payments.
- Committee has read-only governance oversight.
- Each important create/update/approval/selection/payment action should record actor, timestamp, action and relevant entity.
- Audit history must be append-only; normal users must not edit or delete audit records.

## 15. Cross-Cutting Exception Handling

All validation failures must return a consistent API error response. Unauthorized access must be rejected by the backend even if a frontend screen is hidden. Financial or procurement changes must preserve the history of prior values and decisions. Pending exceptions must be visible to the responsible role and must not be silently treated as completed.
