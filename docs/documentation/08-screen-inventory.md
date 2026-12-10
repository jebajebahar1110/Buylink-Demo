# 08 – Screen Inventory

**Status:** Initial inventory for requirements and UI/UX planning  
**Applications:** Supplier Web, Association Administration Web, Shop Owner Mobile  
**Note:** Screen names are provisional. This inventory does not authorize coding before requirements, workflows and API contracts are approved.

## 1. Shared Screens and Patterns

- Sign in
- Forgot/reset password (subject to authentication decision)
- Profile and account settings
- Notifications
- Access denied / session expired
- Loading, empty, validation and error states
- Confirmation dialogs for sensitive actions

## 2. Association Administration Web – Thilakshan

### Dashboard and Monitoring
- Association dashboard
- Operational overview
- Purchasing cycle overview
- Supplier overview
- Reports and audit overview

### Association Setup
- Association profile
- Area list and details
- Shop list and details
- Shop account management

### User and Role Administration
- User list and details
- Create/edit/activate/deactivate user
- Role assignment
- Permission/scope review

### Supplier Administration
- Supplier registration queue
- Supplier application details
- Approve/reject supplier
- Supplier list and profile
- Supplier status management

### Central Product Catalogue
- Product list
- Create product
- Edit product
- Product details
- Category management, if approved
- Activate/deactivate product

**Restriction:** Association Administrator controls the central catalogue. Suppliers do not create or edit catalogue products.

## 3. Supplier Web – Anoja

### Supplier Account
- Supplier dashboard
- Supplier profile
- Supplier users, if subroles are approved
- Notifications

### Catalogue and Availability
- Central catalogue browser
- Product details
- My product availability
- Update availability

### RFQ and Quotation
- My RFQ list
- RFQ details
- Prepare quotation
- Quotation review before submission
- Submitted quotation details
- Quotation history/status

### Purchase Orders and Delivery
- My purchase orders
- PO details and shop allocations relevant to supplier
- Delivery planning
- Delivery batch entry
- Delivery evidence upload, if approved
- Delivery history

### Invoice and Discrepancy
- Invoice/settlement submission, if supplier submission is approved
- Discrepancy list
- Discrepancy details and response
- Payment/settlement status

**Restriction:** Supplier sees only its own records and cannot change shop receipt confirmation, central catalogue data, PO allocation quantities or payment authorization.

## 4. Shop Owner Mobile – Sangeetha

### Home and Catalogue
- Shop Owner dashboard
- Notifications
- Central product catalogue
- Product details

### Purchase Requests
- Active purchasing cycles
- Create purchase request
- Request item/quantity editor
- Request review and submit
- My requests list
- Request details and status
- Edit/cancel submitted request before acceptance only

### Allocations and Delivery
- My shop allocations
- PO/allocation details relevant to shop
- Delivery schedule/status
- Delivery details

### Receipt and Discrepancy
- Confirm received products and quantities
- Report shortage/wrong product/other discrepancy
- Attach evidence, if approved
- Discrepancy status and history

### Finance
- Shop advance due
- Advance payment instructions/status
- Payment history
- Relevant settlement information

**Restriction:** Shop Owner sees only their own shop's data and has no supplier-selection or consolidation approval function.

## 5. Purchasing and Finance Operational Screens

The initial three-application ownership plan does not yet identify a separate Purchasing Officer or Finance Officer application. The team must decide whether these roles use the Association Administration Web application with role-based navigation or require another interface.

Candidate Purchasing Officer screens:
- Purchasing dashboard
- Cycle management
- Request review/acceptance
- Consolidated demand
- MOQ review
- RFQ creation and supplier invitations
- Quotation comparison
- Supplier selection and justification
- Master PO and shop allocations
- Delivery monitoring
- Operational discrepancy review

Candidate Finance Officer screens:
- Finance dashboard
- Shop advance tracking
- Supplier advance records
- Invoice verification
- Financial adjustments
- Supplier balance and payment
- Financial reports

**Important Pending Decision:** Confirm where Purchasing Officer and Finance Officer workflows will be implemented. Do not assume a fourth application.

## 6. UI/UX Deliverables per Screen

For each screen, document:
- Screen purpose and permitted role.
- Entry point and navigation.
- Data displayed and data entered.
- Primary and secondary actions.
- Validation rules.
- Loading, empty, error and success states.
- Read-only versus editable fields.
- API dependencies.
- Mobile/responsive behavior where relevant.

## 7. Approval Gate

Each application owner prepares a screen inventory and workflow mapping. The four team members review cross-application consistency before implementation begins.
