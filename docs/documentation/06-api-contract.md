# 06 – API Contract and Backend Integration

**Status:** Draft API planning baseline – endpoint details require approval  
**API Base Path:** `/api/v1/`  
**Backend:** Node.js + Express  
**Database:** Centralized MySQL  
**Owner:** Jebahar – Backend & Integration

## 1. API Principles

- All frontend applications communicate with the backend through REST APIs.
- Frontend applications must never connect directly to MySQL.
- Use JSON for request and response bodies unless a specific file-upload contract is approved.
- Use consistent HTTP status codes and error structures.
- Validate all input on the backend.
- Authenticate protected requests and authorize every action by role and data scope.
- Do not trust role, shop ID, supplier ID or ownership values supplied by the client without server-side verification.
- Version APIs under `/api/v1/`.
- Document pagination, filtering, sorting and date formats consistently.

## 2. Proposed API Modules

These are logical endpoint groups, not final endpoint approvals.

| Module | Candidate responsibilities |
|---|---|
| Authentication | Sign in, sign out, refresh session/token, current user |
| Users & Roles | User administration, role assignment, permitted scopes |
| Association | Association profile, areas and shops |
| Suppliers | Supplier registration, profile, approval, supplier users |
| Catalogue | Product categories, products, product availability |
| Purchasing Cycles | Create/manage cycles and cycle visibility |
| Purchase Requests | Shop request creation, submission, edit/cancel before acceptance, review |
| Consolidation | Consolidate accepted shop demand and validate MOQ |
| RFQs | Create RFQ, invite suppliers, publish and monitor |
| Quotations | Supplier quotation submission and authorized management |
| Supplier Selection | Compare quotations, record selection and justification |
| Purchase Orders | Master PO creation, shop allocations and approved amendments |
| Advances & Finance | Shop advances, supplier advances, invoices, adjustments and payments |
| Deliveries | Delivery batches and delivery items |
| Shop Receipts | Shop Owner receipt confirmation |
| Discrepancies | Report, review, respond, resolve and record adjustments |
| Reports | Role-scoped operational and financial reports |
| Notifications | In-app notifications and read state |
| Audit | Authorized read-only audit history |

## 3. Suggested Resource Patterns

Illustrative patterns only; exact paths and methods must be approved in the API contract.

- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`
- `GET /products`
- `POST /products` (Association Administrator only)
- `GET /purchasing-cycles`
- `POST /purchasing-cycles`
- `POST /purchase-requests`
- `GET /purchase-requests`
- `PATCH /purchase-requests/{id}` (only while editable under the approved lifecycle)
- `POST /purchase-requests/{id}/submit`
- `POST /purchase-requests/{id}/cancel` (only before Purchasing Officer acceptance)
- `POST /purchase-requests/{id}/accept` (Purchasing Officer)
- `POST /rfqs`
- `POST /rfqs/{id}/invitations`
- `POST /rfqs/{id}/quotations`
- `POST /supplier-selections`
- `POST /purchase-orders`
- `POST /purchase-orders/{id}/allocations`
- `POST /deliveries`
- `POST /shop-receipts`
- `POST /discrepancies`
- `GET /reports/...`

Do not implement these examples as final routes until request/response schemas, permissions and lifecycle rules are agreed.

## 4. Standard Response Shape

Suggested success response:

```json
{
  "success": true,
  "message": "Request completed successfully",
  "data": {},
  "meta": {}
}
```

Suggested error response:

```json
{
  "success": false,
  "message": "The request could not be completed",
  "error": {
    "code": "VALIDATION_ERROR",
    "details": []
  }
}
```

The exact envelope, error codes and pagination metadata must be standardized before frontend integration.

## 5. HTTP Status Code Guidance

- `200 OK`: successful read or update.
- `201 Created`: resource created.
- `204 No Content`: successful action with no response body, if adopted.
- `400 Bad Request`: malformed request.
- `401 Unauthorized`: missing or invalid authentication.
- `403 Forbidden`: authenticated user lacks permission or scope.
- `404 Not Found`: resource does not exist or is not visible to the caller, according to the approved information-disclosure policy.
- `409 Conflict`: invalid lifecycle transition or duplicate/conflicting operation.
- `422 Unprocessable Entity`: semantic validation failure, if adopted consistently.
- `500 Internal Server Error`: unexpected server failure.

## 6. Authorization Requirements

- Association Administrator: association administration and approved master-data functions.
- Purchasing Officer: procurement workflow functions.
- Finance Officer: finance workflow functions.
- Committee: read-only governance oversight.
- Supplier: only its own supplier profile, RFQs, quotations, POs, deliveries and related records.
- Shop Owner: only the sole valid active purchasing shop's requests, allocations, receipts, discrepancies, and permitted financial information. A pending account has no Shop Owner business access. Preserve independently authorized scopes for other roles.
- Supplier User: only permissions explicitly assigned to that user.

The backend must enforce authorization on every endpoint, including object-level ownership checks. Hiding a button in React or React Native is not authorization.

### Shop Owner session and provisioning requirements

The current `/api/v1/auth/me` response exposes `accessScope.shopIds` as an array. Clients must never take its first element as a fallback. Shop Owner operations require exactly one valid active purchasing shop, and any submitted shop or resource ID must be checked against that shop on the server. Zero or conflicting assignments must not grant Shop Owner business access.

The final session response shape, lifecycle status representation, provisioning payloads, and error codes are pending. PENDING is a business state in this document. No new endpoint or existing API behavior is implied.

## 7. Validation Requirements

Validate:
- Required fields, formats, lengths and allowed values.
- Positive/non-negative quantities as appropriate.
- Monetary precision and currency.
- Product and supplier active status.
- Ownership and association/shop/supplier scope.
- Lifecycle transitions.
- Request edit/cancel window.
- MOQ after consolidation.
- Allocation totals against PO quantities.
- Maximum two normal delivery batches and second-batch completion rule.
- Duplicate submissions and idempotency for sensitive actions where needed.

## 8. Frontend Integration Contract

Before a frontend module begins API integration, agree:
- Endpoint and HTTP method.
- Authentication requirement.
- Role and scope requirement.
- Request schema and example.
- Success response schema and example.
- Error codes and validation messages.
- Pagination/filtering behavior.
- Lifecycle preconditions and side effects.

Frontend teams may use mock data during UI development, but mock behavior must not contradict approved business rules. Replace mocks only after the API contract is agreed.

## 9. Pending API Decisions

- Authentication mechanism, token/session lifecycle and password reset.
- API response envelope and error-code catalogue.
- Pagination and filtering conventions.
- File upload and download approach.
- Notification delivery channels.
- Idempotency policy for payments, submissions and other sensitive actions.
- Exact endpoint list and request/response schemas.
- API documentation format and hosting.

### Supplier Web Batch 1

All endpoints below are under /api/v1 and use Supplier bearer authorization unless otherwise noted.

- POST /supplier/quotations creates or edits a draft. Read draft_version from the saved response or GET /supplier/quotations and echo it on edit. Missing or stale versions on an existing draft return 409. Use decimal strings for fractional quantities and prices. The supported scales are three quantity decimals and two price decimals. valid_until is YYYY-MM-DD or null.
- POST /supplier/quotations/:quotationId/revise creates a revision draft with a new draft_version and is_current false. The original submitted quote remains selectable while the draft exists. POST /supplier/quotations/:quotationId/submit takes { "draft_version": "<current token>" }. Submitting a revision supersedes its predecessor and promotes the revision atomically. Reload on 409.
- Purchasing Officer RFQ selection uses the latest submitted offer. Finalization closes remaining drafts with status CLOSED and is_current false, preserving their history. Such drafts are ineligible for selection. A submitted predecessor becomes SUPERSEDED only on successful revision submission, or when finalization reconciles previously superseded legacy offers.
- GET /supplier/purchase-orders/:purchaseOrderId returns the own issued PO with items, shop allocations, and a nullable acknowledgement object. Foreign and non-issued orders return 404.
- POST /supplier/purchase-orders/:purchaseOrderId/acknowledge accepts no body and returns 200 with id, response_type, response_status, and responded_at. A repeated request returns the same receipt. Acknowledgement confirms receipt and leaves commercial terms and PO status unchanged. Dispatch requires issuance and does not require acknowledgement.
- Dashboard, payment and report previews are replaced by unavailable states until real data is wired. Supplier recovery is handled by an administrator. Invoice eligibility, notifications, delivery history, and receipt reconciliation are deferred.

## Supplier Web operational APIs (Batches 2-4)

Paths below are relative to /api/v1. Supplier APIs use a Supplier bearer token and resolve the organization from the authenticated database identity. Success is { success: true, data }. Invalid input returns 400; unauthorized sessions return 401 or 403; missing and foreign records return 404; conflicting state/quantity returns 409. A missing rollout table returns 503 on affected routes. A delivery can still be read before rollout, with approvals unavailable where the approval table is needed.

| Method and path | Request and successful data |
|---|---|
| GET /supplier/deliveries | Paginated { items, next_cursor }. Each batch includes id, batch_number, delivery_reference, status, dispatched_at, arrived_at, schedule_id, schedule_number, purchase_order_id, and po_number. |
| GET /supplier/deliveries/:id | { batch, items, receipts, exceptions, approvals, proof }. Items carry product, PO item, shop, allocation and dispatched/allocated quantities. Receipts include reference, time, recorded status, delivered/accepted/rejected/damaged/missing quantities and discrepancy type/status. Exceptions include type, status, allocation, and expected/actual quantities. Approvals include receipt item ID, approved quantity and time. proof is null. |
| GET /supplier/invoices | Paginated { items, next_cursor }. Rows contain invoice and PO identifiers, invoice date, submitted time, subtotal, charges, total, and recorded invoice status. |
| GET /supplier/invoices/:id | { invoice, items }; items include original PO item ID, invoiced quantity, unit price and line total. Internal review notes are excluded. |
| GET /supplier/purchase-orders/:id/invoice-eligibility | Array of { purchase_order_item_id, product_name, unit_price, eligible_quantity, remaining_quantity } for the owned issued PO. |
| POST /supplier/purchase-orders/:purchaseOrderId/invoices | Existing 201 { invoice, items } envelope. Send invoice_number, invoice_date (YYYY-MM-DD), invoice_subtotal, invoice_total, and items with purchase_order_item_id, invoiced_quantity, unit_price and line_total. Decimal quantities and money are strings. Additional charges, if present, must be zero. |
| GET /supplier/payments | Paginated { items, next_cursor } containing id, payment_number, payment_amount, payment_method, payment_date, payment_status and published_at. Includes only explicitly published, VERIFIED payments. Current payment fields, verification evidence, verifier identity and association, and the full ordered allocation membership and scope must still match the publication. A changed evidence set requires republication. |
| GET /supplier/payments/:id | The same published payment fields plus invoices containing linked own invoice IDs/numbers. Internal references, actor identifiers and finance remarks are excluded. |
| GET /supplier/dashboard | { range, groups }; each group is { available, rows }, with status/count and LKR amount for invoice/payment groups. Counts include quotation versions, issued POs, invited visible RFQs, recorded dispatch batches, invoices and explicitly published verified payments. |
| GET /supplier/reports | Same grouped projection, filtered by optional inclusive ISO date bounds from/to. All groups use one read-only repeatable-read snapshot. CSV is generated by Supplier Web from this response only. Unavailable groups have no exported rows. |
| GET /supplier/notifications | Optional page (starting at 1), limit (1-50), unread=true/false. Data is { items, next_page }; items carry event_type, entity_id, reference, event_at and read_at. Event types are RFQ, PO, DELIVERY and PAYMENT. |
| PATCH /supplier/notifications/:type/:id | Body { read: boolean }. Returns the owned event and its current read_at. Duplicate marks are idempotent. |
| POST /purchasing/receipt-items/:id/invoice-approval | Association Purchasing Officer with supplier_invoice_eligibility.approve. Empty body. Returns { receipt_item_id, approved_quantity }. Captures the current accepted quantity of a confirmed receipt item within the officer's association. |
| POST /finance/supplier-payments/:id/publication | Association Finance Officer with supplier_payments.manage. Empty body. Returns { payment_id, published_at }. Requires non-null verification time, verifier identity in that association, and complete invoice allocation references in the association and supplier's scope. |

Delivery, invoice and payment lists accept limit (default 25, maximum 50), before (opaque decimal ID cursor), search (PO/invoice/payment reference for the respective view), uppercase status, and optional inclusive from/to dates. Lists are newest ID first. Notification pagination is ordered by event time, type, and entity ID.

Invoice submission locks the owned ISSUED PO, reads accepted Shop Owner receipt quantities with a matching explicit officer approval, caps by ordered quantity, and subtracts quantities from current non-rejected invoice versions. A non-current predecessor does not reserve quantity. Rejection does not reactivate a predecessor automatically. Missing predecessor links or competing current versions in one chain return 409. Price must match the PO and the line extension uses exact minor units with half-up rounding to cents. The duplicate invoice-number constraint and transaction remain in force. No receipt/discrepancy action is granted to Suppliers.

Supplier notifications are derived from scoped business events. Read state belongs to the authenticated supplier user, allowing several users in one organization to have independent read state. Association user notification tables are unchanged. Recovery remains administrator-assisted; Supplier Web does not offer self-service reset.

Deployment requires migration 20261129090000-create-supplier-portal-controls.js. Its tables start empty, so existing receipts and payments do not become approved or published automatically. The Purchasing Officer approval permission must be separately granted for rollout. Keep the current Stage 1A identity/grants unchanged until a separate live authorization. Generic file metadata does not establish a Supplier-readable delivery proof relationship, and invoice status is available without a separately published Finance review/rejection note.

## Supplier invoice, proof, and Finance completion

Paths below are relative to `/api/v1`. Success responses use `{ success: true, data }` unless noted.

| Method and path | Authorization and contract |
| --- | --- |
| `POST /supplier/invoices/:id/replacement` | Supplier bearer token, owned current rejected invoice on an issued PO. Same request fields and response as invoice submission. Use a fresh invoice number. Historic invoice remains rejected and becomes non-current. Finance evidence, any allocation, a successor, and insufficient capacity return 409. Foreign invoice IDs return 404. An ambiguous retry should read the original invoice detail to resolve whether a replacement already exists. |
| `GET /supplier/invoices/:id` | Existing scoped detail adds `version` with `rejection_code`, `supersedes_invoice_id`, `replacement_invoice_id`, and `can_replace`. Both lineage links are restricted to the same organization and PO. |
| `POST /finance/supplier-invoices/:id/review` | Association-scoped `FINANCE_OFFICER` with `supplier_invoices.verify`. Body `{decision:"VERIFY"}` or `{decision:"REJECT",reason_code:"QUANTITY_MISMATCH"}`. Rejection codes are `INCORRECT_DETAILS`, `QUANTITY_MISMATCH`, `INVALID_REFERENCE`, and `DOCUMENT_REQUIRED`. Only current submitted invoices without allocations may be reviewed. Internal remarks are excluded from Supplier responses. |
| `POST /finance/supplier-payments` | Association-scoped `FINANCE_OFFICER` with `supplier_payments.manage`. Body fields are `supplier_organization_id`, `payment_number`, `payment_method`, `payment_amount`, `payment_date`, and `allocations`, an array of `{supplier_invoice_id,allocated_amount}`. Amount fields are decimal strings and dates use YYYY-MM-DD. Creates a pending record. Verified, current, same-organization invoice allocations reserve balance immediately. Existing allocation history is conservatively counted without using reversals to release capacity. |
| `POST /finance/supplier-payments/:id/verify` | Same Finance authorization. Body `{payment_number,payment_amount,evidence_reviewed:true}`, supplied only after the officer reviews evidence. The API compares the reference, amount and allocation evidence, then records the verifier and timestamp. The existing publication endpoint remains a separate step. |
| `GET /supplier/payments/:id` | The existing publication gate applies. Linked invoices now include their allocated amounts. |
| `POST /supplier/deliveries/:id/proof` | Supplier bearer token and own dispatched batch on an issued PO. Send raw `image/png` or `image/jpeg`, up to 5 MiB, with optional URI-encoded `X-Proof-Filename`. Identical retries return the existing metadata. A different image for a batch with proof returns 409. |
| `GET /supplier/deliveries/:id/proof` and `GET /supplier/deliveries/:id/proof/download` | Supplier bearer token and same delivery scope. The first returns name, MIME, size and upload time. Download returns an authenticated attachment with private, no-store caching. |
| `GET /purchasing/deliveries/:id/proof/download` | Association-scoped `PURCHASING_OFFICER` with `supplier_delivery_proof.read`. |

The payment API records accounting evidence and does not initiate a bank transfer. `TEST_ONLY` with a `TEST-ONLY-` reference is development-only. Payment visibility and notifications require a matching publication hash. The proof adapter stores binary files in a private directory outside the web root. Development defaults to the current user's LocalAppData BuyLink proof folder on Windows. A deployed instance needs a private mounted directory set via `SUPPLIER_PROOF_DIRECTORY`, with access restricted to the service identity. Back up that directory with its metadata. Keep unreferenced-file reconciliation separate from request handling because a database commit acknowledgement can fail after storage succeeds.

Migration `20261130090000-add-supplier-completion-controls.js` adds a nullable rejection-code column and the proof link table. Applying its down migration removes Supplier-visible rejection codes and proof links. Before any approved rollback of populated data, preserve the links and proof files. The down migration does not delete physical files or file metadata.

## Shop Owner advance payments

| Endpoint | Authorization and contract |
|---|---|
| `GET /payments/my-shop/advances` | Operational `SHOP_OWNER` with `shop.payments.read`. Lists only advances for the active assigned shop. Optional `limit` defaults to 50 and accepts 1–100. Optional `offset` defaults to 0. The `data` array contains `id`, `purchase_order_id`, `required_advance_amount`, `verified_paid_amount`, `outstanding_advance_amount` and `status`, newest first. |
| `POST /payments/my-shop/advances` | Operational `SHOP_OWNER` with `shop.payments.submit`. Submit `shop_advance_id`, `payment_reference_number`, `payment_method` (`BANK_TRANSFER` or `CASH`), `evidence_reference`, `payment_amount` as a decimal string, and `payment_date` in YYYY-MM-DD. Optional `evidence_notes` is accepted. Use the transfer proof reference or association cash receipt number as evidence. The API returns the recorded payment pending Finance Officer verification. |

## Shop financial summary (implementation under verification)

`GET /api/v1/payments/my-shop/financial-summary` requires an authenticated operational Shop Owner, association scope and `shop.payments.read`. It returns a standard success envelope containing `currency`, `liability`, `pending`, `gross_pending`, `reversal_evidence`, and `payment_guidance`. Current liability totals and guidance are explicitly unavailable because completeness and freshness are not established. `gross_pending` contains un-netted gross exact-decimal pending allocations grouped by liability whenever pending allocations reconcile; `pending` is `available` only when reconciled with zero reversals, and `reversal_evidence` exposes linked reversal rows separately without modifying or netting original payments. The endpoint uses a read-only repeatable-read transaction, whose actual database behavior and SQL isolation are tested against an isolated disposable instance. See `documentation/financial-policy/SHOP-FINANCIAL-SUMMARY-FIELD-DICTIONARY.md`. This contract is not release-ready until production integration verification.
