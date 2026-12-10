# 09 – Development Guidelines

**Status:** Team baseline – confirm tool versions and detailed conventions before implementation  
**Project:** BuyLink

## 1. Architecture

- Three client applications: Supplier Web, Association Administration Web and Shop Owner Mobile.
- One centralized Node.js + Express REST backend.
- One centralized MySQL database.
- Modular monolith backend; do not split into microservices without team approval.
- API base path: `/api/v1/`.
- Frontends communicate only with backend APIs.

## 2. Technology Responsibilities

| Area | Owner | Baseline |
|---|---|---|
| Database and backend integration | Jebahar | MySQL, Node.js, Express |
| Supplier Web | Anoja | React |
| Association Administration Web | Thilakshan | React |
| Shop Owner Mobile | Sangeetha | React Native |

Exact framework versions, package manager, UI libraries and build tooling must be recorded after the team confirms them.

## 3. Git and Collaboration

- Keep `main` stable and integration-ready.
- Work on assigned feature branches.
- Do not force-push shared branches.
- Pull the latest `main` before creating or updating a feature branch.
- Use descriptive commits, e.g. `feat: add supplier quotation form`.
- Open pull requests for review and integration.
- Do not commit `.env`, passwords, API keys, tokens or private credentials.
- Resolve merge conflicts carefully; do not overwrite another member's work.
- Keep documentation changes synchronized with approved implementation changes.

**Branch names currently intended:** `backend`, `supplier-web`, `admin-web`, `shop-owner-mobile`. Confirm the final branch ownership and merge policy with the team.

## 4. Coding Practices

- Use clear, consistent naming.
- Keep modules focused and avoid large files with unrelated responsibilities.
- Separate routes, controllers, services, validation and data-access logic in the backend.
- Reuse shared validation and error handling.
- Avoid duplicating business rules across endpoints.
- Keep frontend components reusable and separate API calls from presentation where practical.
- Do not hardcode secrets, role IDs, status IDs or environment-specific URLs.
- Handle loading, empty, success and failure states.

## 5. Security

- Enforce authentication and authorization in the backend.
- Verify record ownership and data scope on every protected operation.
- Validate and sanitize incoming data.
- Hash passwords using an approved secure password-hashing approach.
- Use environment variables for secrets and connection settings.
- Use parameterized queries or a safely configured ORM/query builder.
- Do not expose stack traces, credentials or sensitive internal data to clients.
- Apply least-privilege database credentials.
- Restrict access to audit and financial data.
- Do not log passwords, access tokens or sensitive payment data.

## 6. Database and Transactions

- Use migrations or version-controlled SQL scripts; do not make undocumented manual schema changes.
- Use transactions for multi-step operations that must remain consistent.
- Use `DECIMAL` for monetary values.
- Add indexes based on actual query patterns.
- Preserve procurement and financial history.
- Document schema changes and update the ERD.
- Avoid destructive changes to shared data.

## 7. API and Integration

- Follow the approved `/api/v1/` contract.
- Keep request and response shapes consistent.
- Document validation and error codes.
- Do not assume an endpoint exists until it is implemented and documented.
- Frontend developers may use mock data during UI development.
- Mock data must follow approved statuses, permissions and business rules.
- Coordinate contract changes with all affected team members before implementation.

## 8. Testing

Minimum expected testing:
- Backend unit tests for business logic and validation.
- API integration tests for authentication, authorization and lifecycle transitions.
- Database tests for constraints and transactions.
- Frontend component and workflow tests for critical screens.
- Cross-application integration tests for end-to-end purchasing.
- Negative tests for unauthorized access and invalid state transitions.

Critical scenarios include request locking after acceptance, MOQ after consolidation, supplier data isolation, mandatory supplier-selection justification, allocation quantity validation, two-batch delivery rule, Shop Owner receipt confirmation and financial adjustment authorization.

## 9. Documentation

Update the relevant documentation when an approved change affects:
- Business rules.
- Role permissions.
- Workflows.
- Database schema.
- API contracts.
- Statuses.
- Screens.
- Integration or test progress.
- Pending decisions.

Do not silently change a confirmed business rule. Record the proposal, impact and approval.

## 10. Development Start Gate

Before feature coding begins:
1. Requirements for the relevant module are reviewed.
2. Cross-module dependencies are identified.
3. Relevant workflows and screen inventory are reviewed.
4. Database design and API contract for the relevant integration are approved.
5. Team members agree on mock-data boundaries and integration expectations.

Once contracts are approved, frontend and backend implementation can proceed in parallel. Frontend UI/UX planning may proceed earlier; do not wait for the entire backend implementation to finish.
