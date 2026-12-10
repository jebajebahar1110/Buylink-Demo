# BuyLink – System Architecture

## 1. Architecture style
BuyLink uses a centralized modular-monolith architecture: three independent frontend applications, one Node.js + Express backend application, and one MySQL database. This is not a microservices architecture.

## 2. Technology and ownership
| Component | Technology | Owner |
|---|---|---|
| Supplier Web | React | Anoja |
| Administration Web | React | Thilakshan |
| Shop Owner Mobile | React Native | Sangeetha |
| Backend | Node.js + Express | Jebahar |
| Database | MySQL | Jebahar |
| API prefix | `/api/v1/` | Jebahar |

Exact package versions, frontend state libraries, ORM/query approach, deployment provider and test tooling remain technical decisions until recorded as approved.

## 3. High-level diagram
```mermaid
flowchart TB
 SW[Supplier Web - React] -->|REST API| API[Central Node.js / Express]
 AW[Admin Web - React] -->|REST API| API
 MO[Shop Owner Mobile - React Native] -->|REST API| API
 API --> AUTH[Authentication and Authorization]
 API --> MOD[Business Modules]
 API --> N[Notifications]
 API --> F[External File Storage Adapter]
 AUTH --> DB[(Central MySQL)]
 MOD --> DB
 N --> DB
 F --> META[File metadata in MySQL]
 F --> STORE[External storage]
```

## 4. Frontend boundaries
### Supplier Web – Anoja
Supplier registration/profile and status; own RFQ invitations; quotations and offered quantities; own PO viewing/acknowledgement; delivery updates/proof; discrepancy responses; invoices and own payment history. Supplier users cannot create/edit the central catalogue and cannot view another supplier's private records.

### Administration Web – Thilakshan
Association-level administration; areas/shops/users/roles; supplier approval; central catalogue; purchasing cycle oversight; RFQ/quotation/PO monitoring; delivery/discrepancy monitoring; authorized finance overview and Committee read-only views. It must not bypass Purchasing Officer or Finance Officer responsibilities.

### Shop Owner Mobile – Sangeetha
Own shop profile; catalogue browsing; purchasing cycles; one request per cycle; edit/cancel before Purchasing Officer acceptance only; own request history; own allocations/PO; delivery tracking; product-wise receipt confirmation or discrepancy; own advance/payment history and notifications.

## 5. Backend logical modules
Auth, authorization, users, associations, areas, shops, suppliers, catalogue, purchasing cycles, purchase requests, consolidation, RFQ, quotations, purchase orders, deliveries, receipts, discrepancies, finance, notifications, reports and audit. These are modules inside one backend application, not separate services.

## 6. Proposed backend structure
```text
backend/
├── src/
│   ├── config/
│   ├── database/
│   ├── middleware/
│   ├── modules/
│   ├── routes/
│   ├── utils/
│   ├── app.js
│   └── server.js
├── migrations/
├── tests/
├── .env.example
└── package.json
```
The module folders will be created as implementation begins; this is an initial structure proposal.

## 7. API and security
All clients use REST APIs under `/api/v1/`. Backend validates input, authenticates the actor, checks role permissions, checks supplier/shop/association ownership and validates business-state transitions. Hiding a button in a frontend is not authorization. HTTPS is required in deployed environments.

Exact access-token/refresh strategy, expiry, revocation and secure storage are PENDING.

## 8. Database
One MySQL database; InnoDB; utf8mb4; PK/FK/unique constraints and indexes; DECIMAL for money; UTC timestamps with Sri Lanka local display; transactions for critical multi-record operations; append-only audit records; soft deactivation where history must be preserved. Detailed schema belongs in `05-database-schema.md`.

## 9. Files and notifications
Files such as supplier documents, delivery proof, invoices and discrepancy evidence use external storage. MySQL stores metadata/references, not binaries. In-app notifications are mandatory; push/email may be optional. Notification read state and channel delivery state are separate. Notification failure must not fail the underlying business transaction.

Storage provider, upload policy, notification providers and retry strategy are PENDING.

## 10. Transactions and audit
Transactions/concurrency controls are required for request acceptance, consolidation snapshots, supplier selection/PO creation, PO revisions, advance/payment posting, delivery batch checks, receipt/discrepancy updates and financial reconciliation. Important actions are audited; audit records are append-only.

## 11. Git and deployment
`main` is the integration branch. Developers work on assigned branches and submit Pull Requests. Current intended branches: `backend`, `supplier-web`, `admin-web`, `shop-owner-mobile`; verify branch existence before use. Hosting, domains, CI/CD, backup and monitoring are PENDING.

## 12. Decision authority
Jebahar coordinates shared architecture, database, backend and API contracts. Other developers can propose changes; shared changes require review and approval. See `12-pending-decisions.md`.
