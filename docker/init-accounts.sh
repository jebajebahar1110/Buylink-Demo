#!/bin/sh
# Run during initialization of a fresh MariaDB volume only.
buyLink_initialize_accounts() {
local secret
for secret in "$DB_RUNTIME_PASSWORD" "$DB_MIGRATION_PASSWORD"; do
    case "$secret" in ''|*[!0-9a-f]*) echo "Invalid generated database password" >&2; return 1;; esac
    test "${#secret}" -ge 32 || return 1
done
docker_process_sql <<SQL
CREATE USER 'buylink_runtime'@'%' IDENTIFIED BY '$DB_RUNTIME_PASSWORD';
CREATE USER 'buylink_migrate'@'%' IDENTIFIED BY '$DB_MIGRATION_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE ON buylink_clone.* TO 'buylink_runtime'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES, TRIGGER ON buylink_clone.* TO 'buylink_migrate'@'%';
SQL
}
buyLink_initialize_accounts
