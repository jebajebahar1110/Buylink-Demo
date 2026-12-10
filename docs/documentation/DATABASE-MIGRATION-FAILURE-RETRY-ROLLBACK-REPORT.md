# BuyLink – Database Migration Failure, Retry & Rollback Testing Report (Phase F)

**Date:** 2026-12-04 (Asia/Colombo)  
**Disposable Clone Host:** `127.0.0.1:54998` (`10.4.32-MariaDB`, shut down and removed after verification)  
**Verified Pre-Migration Backup Used:** `C:\Users\UT011174\AppData\Local\BuyLink-Integration-3308\backups\buylink_dev_pre_mig16_18_20261204_132428.sql` (`219,554` bytes, UTF-8, SHA-256 `8FED2A9BDB2537F616160D1EAFE44482BAED4314CC18A20652C72C5576219116`)  
**Phase F Verdict:** **PASS** *(All rehearsal scenarios executed against isolated disposable clones; primary `3308/buylink_dev` verified untouched)*

---

## 1. Rehearsal Verdict Matrix (`PASS` / `BLOCKED`)

| Scenario / Test | Verdict | Exact Observed Evidence |
|---|---|---|
| **Baseline Clone Verification** | **PASS** | Restored into `buylink_rehearsal_f`: **94** tables, **15** `SequelizeMeta` rows, **0** row diffs and **0** `CHECKSUM TABLE` diffs vs. primary `3308/buylink_dev`. |
| **Sequential Migrations `16 → 17 → 18` + Minimum Grants** | **PASS** | Executed as table-scoped `'rehearsal_mgr'@'127.0.0.1'`: Migration 16 → `98` tables / `16` meta; Migration 17 → `102` tables / `17` meta; Migration 18 → `104` tables / `18` meta. Zero baseline row/checksum drift on all `93` app tables (`SequelizeMeta` `15 -> 18` only). All `10` new tables verified `InnoDB`, `utf8mb4`, expected FKs (`1`–`8`), and indexes (`0`–`9`). |
| **Privilege Revocation & App DML Check** | **PASS** | After `REVOKE`, `rehearsal_mgr` DDL rejected (`CREATE` denied); `rehearsal_app` (`SELECT, INSERT, UPDATE, DELETE`) queried all `10` new tables cleanly (`0` rows) while `ALTER` failed with `errno 1142`. |
| **Ordered Rollback (`18 → 17 → 16`) & Reapply (`16 → 17 → 18`)** | **PASS** | Sequential `down()` removed Migrations `18 -> 17 -> 16`, restoring exact `94` tables, `15` `SequelizeMeta` rows, **0** row diffs, and **0** `CHECKSUM TABLE` diffs; reapplying `16 → 17 → 18` restored `104` tables / `18` `SequelizeMeta` rows cleanly. |
| **Failure A — Pre-Execution Defect in Original Grant SQL** | **PASS (CAUGHT & FIXED)** | Running standalone `GRANT REFERENCES ON buylink_rehearsal_f.<new_table>` before table creation failed on MariaDB `10.4.32` with **`ERROR 1146 (42S02): Table doesn't exist`**. Fixed in `DBA-MINIMUM-PRIVILEGE-GRANTS.sql` by combining `REFERENCES` onto `GRANT CREATE, ..., REFERENCES`. |
| **Failure B — Out-of-Order Migration 17 Before 16** | **PASS** | Failed immediately at `CREATE TABLE supplier_invoice_clarifications`: **`errno 1005` / `errno 150` (`Foreign key constraint is incorrectly formed`)**; `94` tables and `15` `SequelizeMeta` rows preserved cleanly. |
| **Failure C — Missing `ALTER` on `addIndex()` (Migration 18)** | **PASS** | With `CREATE, REFERENCES` only (no `ALTER`), `CREATE TABLE shop_advance_excess_requests` succeeded and **committed implicitly** (`orphanExists: true`), then failed on Statement 2 (`ALTER TABLE shop_advance_excess_requests ADD INDEX idx_excess_req_advance_status`) with **`errno 1142` (`ALTER command denied`)**, leaving `SequelizeMeta` at `15`. Retry after granting `CREATE, ALTER, INDEX` succeeded (`96` tables, `16` meta) only because zero secondary indexes existed yet. |
| **Failure D — Blind Retry Index Collision & InnoDB FK Coupling** | **PASS** | After `shop_advance_excess_requests` + indexes existed (`shop_advance_refunds` dropped to simulate mid-`up()` crash), blind retry failed with **`errno 1061` (`ER_DUP_KEYNAME`: `Duplicate key name 'idx_excess_req_advance_status'`)**. Also observed MariaDB `errno 1553` when attempting to drop `idx_excess_req_shop_status` directly because InnoDB had replaced the standalone FK index with that composite index. Controlled cleanup (`down()` on empty orphan / backup restore) then reapplying `up()` passed (`96` tables, `16` meta). |
| **Failure E — Out-of-Order `down(16)` Partial Destruction Hazard** | **PASS (HAZARD PROVED)** | Calling `MIG16.down()` while `MIG17` was still applied dropped `supplier_invoice_line_ledger_balances` implicitly **before** failing on `DROP TABLE supplier_payment_ledger_events` with **`errno 1451` (`foreign key constraint fails`)** (`104 → 103` tables). |
| **Full Backup Recovery Test** | **PASS** | Dropped corrupted `buylink_fail_test` and restored `buylink_dev_pre_mig16_18_20261204_132428.sql` cleanly → **94** tables, **15** `SequelizeMeta` rows restored. |
| **Primary `3308/buylink_dev`, `3307`, `3306`, `.env`, Git Integrity** | **PASS** | Post-rehearsal verification on primary `127.0.0.1:3308/buylink_dev` confirmed **94** tables, **15** `SequelizeMeta` rows, `ROW_DIFFS: []`, `CHECKSUM_DIFFS: []`; `54998` shut down & removed; `3307` (`11/25/2026` timestamps), `3306` (`PID 17588`), `.env`, and Git `HEAD` (`64b4b55784d2ffe9be18e355425ad5d19117847e`) untouched. |

---

## 2. Operational Safety Conclusions (`Safe` vs. `Unsafe` / Manual DBA Intervention)

* **SAFE:**
  * Sequential `up()` (`16 → 17 → 18`) after combining `REFERENCES` with `CREATE` on newly created parent tables and confirming `CREATE, ALTER, INDEX` on indexed tables.
  * Clean sequential `down()` (`18 → 17 → 16`) **only when tables contain zero irreplaceable business rows**.
  * Full recovery via `buylink_dev_pre_mig16_18_20261204_132428.sql` (`mysql.exe --default-character-set=utf8mb4`).
* **UNSAFE WITHOUT DBA INTERVENTION:**
  * Blind retry of `up()` if any `addIndex()` statement succeeded before failure (`ER_DUP_KEYNAME` / `errno 1061`).
  * Blind execution of `down()` on populated tables (`DROP TABLE` deletes all data) or out-of-order `down(16)` before `down(17)` (implicitly drops `supplier_invoice_line_ledger_balances` before `errno 1451`).
  * Standalone `GRANT REFERENCES` or `GRANT ALTER, INDEX` on not-yet-created tables (`ERROR 1146` unless paired with `CREATE`).
