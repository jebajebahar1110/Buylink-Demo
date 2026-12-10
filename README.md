# BuyLink

BuyLink is a cooperative retail purchasing system with an Express and Sequelize API, an Admin Web portal, a Supplier Web portal, and an Expo Shop Owner app.

| Component | Source |
| --- | --- |
| Backend API and MariaDB migrations | [apps/backend](apps/backend) |
| Admin Web | [apps/admin-web-integration-2026-11-29/admin-web](apps/admin-web-integration-2026-11-29/admin-web) |
| Supplier Web | [apps/supplier-web-integration-2026-11-29](apps/supplier-web-integration-2026-11-29) |
| Shop Owner Mobile | [apps/shop-owner-mobile-latest/mobile-app](apps/shop-owner-mobile-latest/mobile-app) |

The purchasing flow covers next-cycle demand, officer review and cycle opening, official requests, consolidation, RFQs and quotations, purchase orders, dispatch, receipts, and financial tracking.

## Local setup

1. Install Node.js 24 and MariaDB. Run the following from each application directory to install its locked dependencies.

   ```powershell
   npm ci
   ```

2. Configure an authorized local MariaDB schema and copy the backend's `.env.example` to `.env`. Set the database connection and generate a local JWT secret. Use the migrations in `apps/backend/migrations` for a fresh schema. With the migration account and correct database configured, run `npx sequelize-cli db:migrate:status` before `npx sequelize-cli db:migrate`. The runtime account can use DML-only grants.
3. Run `npm start` in the backend and `npm run dev` in each web portal. Configure the web API URLs using their respective `.env.example` files. Portable demo ports are Backend **5000**, Admin Web **5173**, Supplier Web **5174**, and MariaDB **55108**.
4. For mobile development, configure the API URL in the mobile `.env` and run `npm start`. The Android `usb-demo` EAS profile uses `http://127.0.0.1:5000/api/v1`. With an authorized Android device connected, run `adb reverse tcp:5000 tcp:5000`. Building an in-place update requires the existing Android signing identity.

This public source tree excludes the private portable database snapshot, demo credentials, signing materials, and delivery proofs. The snapshot restore scripts in `scripts/` require those inputs from an authorized local copy. A fresh migration creates the schema. Demo accounts and transactions must be provisioned separately.

## Verification

- Backend and Supplier Web use `npm test`.
- Admin Web uses `npm test` and `npm run build`.
- Supplier Web uses `npm run build`.
- Mobile uses `node --test tests/*.test.mjs` and `npx tsc --noEmit`. Install Supplier Web dependencies too, since the mobile render tests share its React and jsdom packages.
- See the [system architecture](docs/documentation/01-system-architecture.md) and [database schema](docs/documentation/05-database-schema.md).
