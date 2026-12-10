# BuyLink – Project Overview

## Project identity
**BuyLink – Cooperative Retail Purchasing & Association Intelligence Platform** is a final-year software engineering project that digitizes cooperative purchasing between an association, its member shops and approved suppliers.

## Objectives
- Centralize product catalogue management.
- Collect shop-level purchase requests and consolidate demand.
- Validate MOQ against consolidated quantities.
- Invite approved suppliers to quote and compare quotations.
- Select a supplier with mandatory justification.
- Create a Master PO with product-wise quantities and shop-wise allocations.
- Coordinate direct-to-shop delivery, receipt confirmation and discrepancies.
- Manage advances, invoices, supplier payments and reconciliation.
- Enforce role permissions, ownership restrictions, notifications and audit history.

## Applications and owners
| Component | Technology | Owner | Scope |
|---|---|---|---|
| Supplier Web | React | Anoja | Registration, RFQs, quotations, PO acknowledgement, deliveries, invoices, payment tracking |
| Association Administration Web | React | Thilakshan | Association, areas, shops, users, supplier approval, catalogue, oversight |
| Shop Owner Mobile | React Native | Sangeetha | Catalogue, requests, allocations, delivery receipt, discrepancies, shop payments |
| Central Backend | Node.js + Express | Jebahar | APIs, authentication, authorization, business logic, integration |
| Central Database | MySQL | Jebahar | Central relational data and transaction integrity |

## Architecture
One centralized modular-monolith backend and one centralized MySQL database serve all three frontend applications. Frontends communicate through REST APIs under `/api/v1/`; they never connect directly to MySQL.

## Roles
Association Administrator, Committee Member (read-only governance), Purchasing Officer, Finance Officer, Supplier/Supplier User, Shop Owner. There is no Super Admin.

## Main lifecycle
Association setup → supplier registration/approval → catalogue → purchasing cycle → shop requests → consolidation/MOQ → RFQ → quotations → supplier selection → Master PO/allocations → advances → direct deliveries → shop receipt/discrepancy → invoice verification → supplier payments → reconciliation.

## Team
- Jebahar: database, backend, API contracts and integration.
- Anoja: Supplier Web.
- Thilakshan: Association Administration Web.
- Sangeetha: Shop Owner Mobile.

## Repository
```text
buylink-platform/
├── backend/
├── supplier-web/
├── admin-web/
├── shop-owner-mobile/
└── documentation/
```

## Documentation authority
The `documentation/` directory is the official shared project knowledge source. Approved decisions must be recorded there. ChatGPT conversations and personal notes are not authoritative. Unresolved matters must be marked PENDING in `12-pending-decisions.md`.
