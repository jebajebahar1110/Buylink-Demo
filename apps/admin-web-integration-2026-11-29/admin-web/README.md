# BuyLink - Association Administration Web

## Overview

Association Administration Web frontend for the
BuyLink Cooperative Retail Purchasing and
Association Intelligence Platform.

## Technology Stack

- React
- Vite
- React Router
- JavaScript
- CSS

## Supported Roles

1. Association Administrator
2. Purchasing Officer
3. Finance Officer
4. Committee Member

## Installation

npm install

## Development Server

npm run dev

Local URL:

http://localhost:5173

## Development Preview

Administrator:
http://localhost:5173/__preview/administrator/dashboard

Purchasing Officer:
http://localhost:5173/__preview/purchasing/dashboard

Finance Officer:
http://localhost:5173/__preview/finance/dashboard

Committee Member:
http://localhost:5173/__preview/committee/dashboard

These are development-only UI preview routes,
not authenticated production accounts.

## Production Build

npm run build

## Lint Verification

npm run lint

## Permission Tests

node --test tests/access.test.mjs

## Backend Configuration

Configure VITE_API_BASE_URL using the agreed backend
REST API URL.

Refer to BACKEND_INTEGRATION.md for provisional
data requirements, callback interfaces, security
requirements and integration instructions.

## Development Branch

admin-web-dev

## Current Implementation

- Authentication screens
- Role-based navigation
- Four role-specific dashboards
- Association administration modules
- Product and category management
- Supplier application review
- Purchasing cycle management
- RFQ and quotation workflows
- Purchase orders and shop allocations
- Delivery and discrepancy workflows
- Finance operations
- Financial reconciliation and CSV export
- Committee analytics
- Audit log interface
- Responsive dashboard layout
- Automated frontend permission tests

## Current Limitations

The backend is not connected.

Live authentication, record retrieval, database
updates, notifications and financial transactions
require the approved backend services.

Final browser testing and end-to-end integration
testing are required before production deployment.

