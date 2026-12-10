# BuyLink - Backend Integration Guide

## 1. Project Overview

BuyLink is a Cooperative Retail Purchasing and
Association Intelligence Platform.

This application is the Association Administration Web
frontend.

Technology stack:
- React
- Vite
- React Router
- JavaScript
- CSS
- Planned Node.js and Express REST API
- Central MySQL database

The frontend must never connect directly to MySQL.

## 2. Supported Roles

- Association Administrator
- Purchasing Officer
- Finance Officer
- Committee Member

The platform operates within a single association.

## 3. Application Structure

src/components/common
src/components/layout
src/pages/administrator
src/pages/purchasing
src/pages/finance
src/pages/committee
src/pages/auth
src/pages/common
src/services/api
src/utils/access.js
src/App.jsx
tests/access.test.mjs

## 4. Authentication Integration

The backend must provide an agreed authentication
and session management contract.

Required capabilities:

- User authentication
- Authenticated user information
- Assigned role
- Account status validation
- Session expiration
- Logout
- Password reset
- Password change

Authentication is currently not connected.

No fake credentials or production authentication
bypass are implemented.

Protected routes must remain inaccessible until
authentication succeeds.

The backend must independently validate authentication
and authorisation for every protected operation.

## 5. API Integration

The planned REST API base path is /api/v1/.

The frontend API utility is located at:

src/services/api/api.js

Configure the environment variable:

VITE_API_BASE_URL

The Vite development server defaults to http://localhost:5000/api/v1.
Set VITE_API_BASE_URL in the build environment for production builds.
For a production build intended to run against the local backend, set it to
http://localhost:5000/api/v1 before building. Cross-origin browser clients
require their exact frontend origin to be allowed by the backend.

Admin Web sends email and password to POST /auth/login and reads data.token.
It sends that token as a Bearer token to GET /auth/me. The session uses
returned user.roles[].code, user.permissions[].code, and accessScope.
The token is stored in sessionStorage after session verification.
A 401 on the current authenticated session clears it. A 403 on a business
request presents an authorization error and leaves the session in place.

Never store database credentials in frontend
environment variables.

Vite environment variables are publicly accessible
in the browser bundle.

## 6. Association Administration

Required backend capabilities:

- Association profile retrieval and authorised updates
- Area management
- Shop registration and management
- User management
- Role assignment
- Account activation and deactivation
- Supplier application review
- Supplier approval and rejection
- Product category management
- Central product catalogue management
- Audit log retrieval
- Association settings retrieval

## 7. Purchasing Operations

Required backend capabilities:

- Purchasing cycle management
- Purchase request retrieval and review
- Purchase request acceptance and rejection
- Demand consolidation
- MOQ validation
- RFQ creation
- Approved supplier invitations
- Supplier quotation retrieval
- Quotation comparison
- Supplier selection with mandatory justification
- Purchase order creation
- Shop allocation management
- Delivery monitoring
- Authorised delivery recording
- Discrepancy reporting and resolution

Supplier-submitted quotations must not be editable
by association officers.

Final MOQ eligibility and quantity limits must be
validated by the backend.

Delivery recording permissions require confirmation
against the approved business rules.

## 8. Finance Operations

Required backend capabilities:

- Shop advance recording
- Supplier advance recording
- Supplier invoice verification
- Supplier payment recording
- Outstanding balance retrieval
- Financial adjustments
- Financial reconciliation
- Financial report retrieval

Currency: LKR.

The shop advance baseline is 30 percent.
The exact calculation base and final policy
must be confirmed before integration.

Payment calculations must use appropriate decimal
precision.

The backend must prevent unauthorised payments,
duplicate payments and payments exceeding the
authorised payable amount.

## 9. Committee Intelligence

Required backend capabilities:

- Purchasing analytics
- Demand analysis
- Supplier performance
- Purchasing savings reports
- Financial reports
- Audit logs
- Authorised governance records

Committee access to operational and financial
records is read-only.

Savings calculation methodology and analytics
definitions must be agreed with the backend team.

## 10. Frontend Data Contracts

The following are provisional frontend property
names, not approved database column names or API
response schemas.

### Areas

- id
- name
- active

### Shops

- id
- name
- areaId
- areaName
- address
- status

### Product Categories

- id
- name
- description
- active
- productCount
- status

### Products

- id
- code
- name
- categoryId
- categoryName
- brand
- size
- packaging
- unit
- description
- status
- allowedActions

The backend generates unique product codes.

Product variants must remain distinct catalogue
records.

Historical products must not be permanently deleted.

### Suppliers

- id
- name
- registrationNumber
- contactPerson
- email
- phone
- address
- status
- approved

### Purchasing Cycles

- id
- name
- startDate
- closingDate
- description
- status
- allowedActions

### Consolidated Demand

- id
- cycleId
- productName
- requestedQuantity
- minimumQuantity
- quantity
- eligibleForRfq

### RFQs

- id
- reference
- cycleId
- closingDate
- status
- invitedSupplierIds
- allowedActions

### Quotations

- id
- reference
- rfqReference
- productId
- productName
- supplierName
- unitPrice
- quantity
- unit
- totalAmount
- deliveryDate
- validUntil
- status

### Shop Allocations

- id
- allocatedQuantity
- maximumAllocatableQuantity
- allowedActions

### Supplier Payments

- id
- reference
- supplierName
- invoiceNumber
- verifiedAmount
- paidAmount
- balanceAmount
- maximumPayableAmount
- status
- allowedActions

The backend must supply authoritative action
eligibility and transaction limits.

## 11. Frontend Callback Integration

ManagementPage:

onSave(form, existingRecord)

WorkflowForm:

onSubmit(values)

ProductManagement:

onSave(form, existingRecord)
onStatusChange(values)

SupplierApplications:

onReview(reviewDetails)

PurchasingWorkspace:

onCreateRfq(values)
onInviteSupplier(values)
onCreatePurchaseOrder(values)
onCreateDiscrepancy(values)
onRecordDelivery(values)
onAction(actionDetails)

Finance operation tables:

onAction(actionDetails)

Authentication and account callbacks must also be
connected to the approved authentication contract.

These callbacks are integration interfaces.
They are not currently connected API operations.

## 12. RFQ Creation Payload

Provisional frontend payload:

- cycleId
- closingDate
- supplierIds
- demandItemIds
- notes

Only approved suppliers and eligible demand items
may be submitted.

## 13. RFQ Invitation Payload

Provisional frontend payload:

- rfqId
- supplierId
- remarks

Duplicate invitations must be rejected by the
backend even if frontend validation succeeds.

## 14. Operation Action Payload

Provisional frontend payload:

- id
- action
- remarks

Depending on the operation:

- quantity
- amount
- paymentReference

The backend must validate the operation against
the authenticated role, current record status,
business rules and authorised limits.

## 15. Security Requirements

- Server-side role-based access control
- Input validation
- Safe database queries
- Secure password hashing
- Secure session management
- Authorised record access
- Financial transaction validation
- Duplicate transaction prevention
- Appropriate database transactions
- Audit logging
- Restricted CORS configuration
- HTTPS in production

Frontend route restrictions are not a substitute
for backend security.

## 16. Development Preview

Development preview routes:

/__preview/administrator/dashboard
/__preview/purchasing/dashboard
/__preview/finance/dashboard
/__preview/committee/dashboard

These routes exist for local UI development.

They must not provide production authentication
or access to live association records.

Preview routing is restricted to development mode.

## 17. Verification

Run:

npm run build
npm run lint
node --test tests/access.test.mjs

Latest recorded automated verification:

- Production build passed
- ESLint passed
- 33 permission tests passed
- 0 failed permission tests

Complete browser functional testing and live
backend integration testing are still required.

## 18. Integration Completion Checklist

- Agree database and API contracts
- Confirm authentication mechanism
- Configure environment variables
- Connect login and session handling
- Connect association administration modules
- Connect purchasing workflows
- Connect finance workflows
- Connect committee dashboards and analytics
- Validate backend role permissions
- Verify financial business rules
- Complete end-to-end integration tests
- Prepare production deployment

## 19. Current Status

The main frontend screens, role workspaces,
management forms, workflow forms and navigation
have been implemented.

Actual authentication, database operations,
live information retrieval and transaction
processing require backend integration.

No live data or successful database operations
are simulated.

