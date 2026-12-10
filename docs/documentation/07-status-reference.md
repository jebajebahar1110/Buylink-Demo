# 07 – Status Reference

**Status:** Draft reference – final values and transitions require approval  
**Purpose:** Keep lifecycle terminology consistent across database, backend and all three applications.

> Do not reuse one status list for different business entities. The values below are suggested starting points, not a final enum definition.

## 1. User Account

| Candidate status | Meaning |
|---|---|
| `PENDING` | Account setup or approval is incomplete |
| `ACTIVE` | Account may sign in, subject to permissions |
| `SUSPENDED` | Access temporarily disabled |
| `DEACTIVATED` | Account disabled |

**Pending:** Whether account invitation and email/phone verification need separate statuses.

## 2. Supplier

| Candidate status | Meaning |
|---|---|
| `PENDING_REVIEW` | Awaiting Association Administrator review |
| `APPROVED` | Eligible for RFQ invitations |
| `REJECTED` | Registration rejected |
| `SUSPENDED` | Temporarily not eligible |
| `INACTIVE` | No longer participating |

## 3. Purchasing Cycle

| Candidate status | Meaning |
|---|---|
| `DRAFT` | Being prepared |
| `OPEN` | Shop requests may be submitted |
| `CLOSED` | New submissions are no longer accepted |
| `IN_REVIEW` | Requests are being reviewed |
| `CONSOLIDATED` | Consolidated demand is prepared |
| `COMPLETED` | Cycle workflow completed |
| `CANCELLED` | Cycle cancelled |

**Pending:** Exact transitions and whether a cycle may reopen.

## 4. Shop Purchase Request

| Candidate status | Meaning |
|---|---|
| `DRAFT` | Shop Owner is preparing the request |
| `SUBMITTED` | Submitted and awaiting Purchasing Officer action |
| `ACCEPTED` | Accepted by Purchasing Officer; locked for Shop Owner edits |
| `REJECTED` | Not accepted |
| `CANCELLED` | Cancelled before acceptance under the approved rule |

**Confirmed lifecycle rule:** Shop Owner may edit/cancel a submitted request only before Purchasing Officer acceptance.  
**Pending:** Rejection reason, resubmission and late-request behavior.

## 5. RFQ

| Candidate status | Meaning |
|---|---|
| `DRAFT` | Being prepared |
| `ISSUED` | Sent to invited suppliers |
| `RESPONSES_RECEIVED` | One or more quotations received |
| `CLOSED` | Response window closed |
| `UNDER_EVALUATION` | Quotations being compared |
| `AWARDED` | Supplier selection completed |
| `CANCELLED` | RFQ cancelled |

## 6. Supplier Quotation

| Candidate status | Meaning |
|---|---|
| `DRAFT` | Supplier preparing quotation |
| `SUBMITTED` | Quotation submitted |
| `UNDER_REVIEW` | Purchasing Officer evaluating |
| `SELECTED` | Supplier quotation selected |
| `NOT_SELECTED` | Not selected |
| `WITHDRAWN` | Only if withdrawal is approved by business rules |
| `EXPIRED` | Response validity expired, if applicable |

**Pending:** Revision, withdrawal, late submission and validity rules.

## 7. Purchase Order

| Candidate status | Meaning |
|---|---|
| `DRAFT` | Being prepared |
| `ISSUED` | Sent to supplier |
| `ACKNOWLEDGED` | Supplier acknowledged, if this step is adopted |
| `PARTIALLY_DELIVERED` | Some quantity delivered |
| `DELIVERED` | Required quantity delivered, subject to receipt verification |
| `COMPLETED` | Operational and financial completion criteria met |
| `CANCELLED` | Cancelled under an authorized process |
| `AMENDED` | Amendment state or version marker, if adopted |

**Pending:** Supplier acknowledgment, amendment and cancellation lifecycle.

## 8. Advance and Payment

Candidate payment statuses:
- `PENDING`
- `RECORDED`
- `VERIFIED`
- `FAILED`
- `REVERSED`
- `REFUNDED`
- `CANCELLED`

The exact distinction between payment initiation, receipt, verification and settlement must be finalized. Never mark a payment as verified solely because a user entered a value.

## 9. Delivery Batch

Candidate statuses:
- `PLANNED`
- `DISPATCHED`
- `DELIVERED`
- `PARTIALLY_DELIVERED`
- `RECEIPT_PENDING`
- `RECEIPT_CONFIRMED`
- `DISCREPANCY_REPORTED`
- `CANCELLED`

**Confirmed baseline:** Maximum two normal batches per shop allocation; second batch must complete outstanding quantity. An incomplete second batch requires exception review.

## 10. Shop Receipt

Candidate statuses:
- `PENDING_CONFIRMATION`
- `CONFIRMED`
- `PARTIALLY_ACCEPTED`
- `DISCREPANCY_REPORTED`
- `UNDER_REVIEW`
- `RESOLVED`

Shop Owner confirmation is required; supplier evidence alone is not sufficient.

## 11. Discrepancy

Candidate statuses:
- `OPEN`
- `SUPPLIER_RESPONSE_PENDING`
- `UNDER_PURCHASING_REVIEW`
- `UNDER_FINANCE_REVIEW`
- `RESOLVED`
- `REJECTED`
- `CLOSED`

The actual path depends on whether the issue is operational, financial or both.

## 12. Status Design Rules

- Store status values consistently and validate transitions in the backend.
- Record who changed a status, when and why.
- Do not let clients submit arbitrary status strings.
- Keep status labels separate from internal status codes.
- Do not delete historical status events.
- Finalize all status lists and transition diagrams with the team before implementation.
