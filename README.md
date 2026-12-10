# BuyLink

BuyLink connects cooperative retail shops, purchasing officers, suppliers and finance teams. The four applications cover demand, purchasing cycles, RFQs, orders, dispatch, receipts and financial tracking.

## Start from a fresh clone

Install Git and Docker Desktop on Windows or macOS. On Linux, install Docker Engine and its Compose v2 plugin. Start Docker and use Linux containers. Node.js and MariaDB are supplied inside the containers.

```sh
git clone https://github.com/jebajebahar1110/Buylink-Demo.git
cd Buylink-Demo
```

| Platform | Copy the template | One-command setup |
| --- | --- | --- |
| Windows PowerShell | `Copy-Item .env.example .env` | `powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/setup.ps1` |
| macOS / Linux | `cp .env.example .env` | `sh scripts/setup.sh` |

Setup also copies the template if missing. On a new volume it fills the empty secrets with cryptographically random values. Keep the original local `.env` with the database volume. On POSIX, protect a manually copied file with `chmod 600 .env`. On Windows, save it in a private checkout protected by your Windows user permissions. Change the host ports in `.env` before setup if they are occupied.

| Application | Default address |
| --- | --- |
| Backend | http://localhost:15000/api/v1/health |
| Admin Web | http://localhost:15173 |
| Supplier Web | http://localhost:15174 |

The browser portals use their own origin for `/api/v1`. Nginx forwards that path to `backend:5000` inside Compose. MariaDB is reachable only within Compose at `db:3306`, with no database host-port publication. Direct database administration uses `docker compose exec db` and the internal client. The one-time migrator has schema-scoped DDL permissions. The backend uses the separate DML-only account. Compose waits for MariaDB and the migration exit status before starting the backend, then waits for database-backed API health before starting the web portals.

The source directories are [backend](apps/backend), [Admin Web](apps/admin-web-integration-2026-11-29/admin-web), [Supplier Web](apps/supplier-web-integration-2026-11-29) and [Shop Owner Mobile](apps/shop-owner-mobile-latest/mobile-app). Their `.env.example` files apply to non-container development.

## Optional synthetic demo

Fresh setup migrates an empty schema and creates no application accounts. After setup, opt in from a private terminal:

```sh
docker compose run --rm backend node scripts/provision-compose-demo.js --synthetic-demo
```

This creates a synthetic association, two shops, two suppliers, four association officers and a sample catalogue. It prints eight newly generated logins once. Save them in a local password manager. The command creates no completed receipts or payments. A second run preserves existing account credentials and rejects a duplicate demo. To practice the workflow, use Products → Request Next Purchasing Cycle, then open the cycle as Purchasing Officer, submit official requests as the shops, and proceed to consolidation and RFQs.

## Shop Owner Mobile

Install Node.js 24 and Android platform tools where needed. From `apps/shop-owner-mobile-latest/mobile-app`, run `npm ci`, copy `.env.example` to `.env`, and set `EXPO_PUBLIC_API_URL` for the target:

| Device | API URL and routing |
| --- | --- |
| Android emulator | `http://10.0.2.2:15000/api/v1` |
| USB Android | `http://127.0.0.1:15000/api/v1`. Run `adb reverse tcp:15000 tcp:15000`. |
| Physical Android on Wi-Fi | Use `http://<computer-LAN-IP>:15000/api/v1`. Find the address under your active network interface. Set `API_BIND` to that address in the root `.env` and run the start script again. Permit access only on the trusted local network. |
| Wireless ADB | Pair through Android Developer options, then use `adb reverse` with the USB URL. |

Run `npm start` and open the native development client or a compatible Expo Go version. Restart Metro after editing `.env`. The existing signed `usb-demo` APK profile still targets device port **5000**. To use that APK with the default clone stack, run `adb reverse tcp:5000 tcp:15000`. Building an in-place Android update requires the existing signing identity.

## Lifecycle and troubleshooting

Use `scripts/start.ps1`, `scripts/status.ps1`, and `scripts/stop.ps1` in Windows PowerShell. On macOS/Linux run `sh scripts/start.sh`, `sh scripts/status.sh`, or `sh scripts/stop.sh`. The underlying `docker compose stop` preserves database and proof volumes. Let it finish before shutting down the computer. Startup checks the migration ledger and applies pending migrations only. Keep the Compose project name stable to reuse the same database.

If startup fails, use `docker compose ps -a` and `docker compose logs db migrate backend` locally. An exited migration service with code zero is expected. A failed migration can leave partially applied DDL. Inspect the error and ledger before retrying. For database authentication errors on an existing volume, restore the original `.env`. Setup does not reset database credentials. Existing portable deployment scripts under `scripts/0*-*.ps1` belong to the historical snapshot workflow and require its private inputs.

### Backup and fresh reset

Back up the named database volume with a MariaDB logical dump. Save the file privately because it contains account hashes and business data. For example, enter the database container with `docker compose exec db sh` and run:

```sh
mariadb-dump --single-transaction --quick --triggers --routines --events -uroot -p buylink_clone > /tmp/buylink-backup.sql
```

Enter the existing root password from your local `.env` at the prompt. Copy the backup out using `docker compose cp db:/tmp/buylink-backup.sql <private-path>` and verify that it restores to an isolated schema before relying on it. Back up proof uploads separately.

For a blank environment, stop the current stack, keep its `.env` and backups, and use a distinct Compose project name and a new checkout. This creates a separate set of volumes. Setup guards against replacing credentials for an existing project volume. Use different published ports if both stacks will run together. The normal lifecycle never deletes a volume.

## Tests

Run `npm ci` in each application before local validation. Backend and both portals use `npm test`. The portals use `npm run build`. Mobile uses `node --test tests/*.test.mjs` and `npx tsc --noEmit`. Its render tests also require Supplier Web dependencies. The GitHub workflow exercises Compose on a fresh runner.
