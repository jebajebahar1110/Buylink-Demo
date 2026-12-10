# BuyLink – Database Migration Schema & Data Verification Report

**Date:** 2026-12-04 (Asia/Colombo)  
**Target Instance:** `127.0.0.1:3308 / buylink_dev`  
**Stage Verdict:** **BLOCKED FOR LIVE VERIFICATION** *(Offline model/migration structural parity: **PASS**)*

---

## 1. Live Schema & Data Verification Status (`BLOCKED`)

Because `127.0.0.1:3308` (`buylink_dev`) is offline and DBA credentials were not provided, live post-migration verification could **not** run:

* Live table existence & `SHOW CREATE TABLE` inspection for the 10 expected new tables (`16–18`): **BLOCKED**
* Live column/type, index/uniqueness, FK constraint, and `CHECK` constraint verification: **BLOCKED**
* Live `SequelizeMeta` (`18` chronological entries) query: **BLOCKED**
* Post-migration baseline row-count preservation check (`users`, `supplier_users`, `associations`, `purchase_orders`, `supplier_invoices`, `shop_advances`, `shop_payment_transactions`, etc.): **BLOCKED**

---

## 2. Offline Structural & Sequelize Model Parity (`PASS`)

Verified offline against `main` (`64b4b55784d2ffe9be18e355425ad5d19117847e`):

* **Sequelize Model Loading (`backend/models/index.js`):** Loaded **101** `db` keys cleanly (**99** exported Sequelize models mapping to **99 unique physical tables** + `sequelize` + `Sequelize`), with zero association or duplicate-model errors.
* **Complete 18-Migration Inventory Parity:** All 18 migrations (`20261120082517`..`20261203120000`) define **103 unique application tables** (plus `SequelizeMeta` = **104 physical tables** total once Migrations 16–18 run on `3308 / buylink_dev`).
* **Intentional Migration-Only Tables Without Standalone Model Exports (4 Tables):**
  1. `supplier_receipt_approvals` (Migration 11)
  2. `supplier_payment_publications` (Migration 11)
  3. `supplier_notification_reads` (Migration 11)
  4. `supplier_delivery_proofs` (Migration 12)
  *(Intentionally accessed by `supplierOperations.service.js` and `supplierDeliveryProof.service.js` via parameterized SQL / `QueryTypes` rather than Sequelize model definitions.)*
* **On-Disk Pre-Execution Baseline (`data_buylink_isolated_20261128\buylink_dev`):** Remains at **94 `.frm`** tables (Migrations `1–15`), with `data_recovery_20261125` (`3307`) untouched at **86 `.frm`** tables (`ibdata1` timestamp `2026-11-25 14:04:19`).
