#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose version >/dev/null
docker info >/dev/null
umask 077
if [ ! -f .env ]; then cp .env.example .env; fi
if grep -Eq '^(DB_ROOT_PASSWORD|DB_RUNTIME_PASSWORD|DB_MIGRATION_PASSWORD|JWT_SECRET)=$' .env; then
    project=${COMPOSE_PROJECT_NAME:-$(sed -n 's/^COMPOSE_PROJECT_NAME=//p' .env | tr -d '\r')}
    : "${project:?Set COMPOSE_PROJECT_NAME in .env}"
    volumes=$(docker volume ls -q --filter label=com.docker.compose.volume=db-data --filter "label=com.docker.compose.project=$project")
    if [ -n "$volumes" ]; then
        echo 'A BuyLink database volume already exists. Restore its original .env before setup.' >&2
        exit 1
    fi
    if grep -Eq '^(DB_ROOT_PASSWORD|DB_RUNTIME_PASSWORD|DB_MIGRATION_PASSWORD|JWT_SECRET)=.+' .env; then
        echo 'Fill all four secrets or leave all four empty on a fresh installation.' >&2
        exit 1
    fi
    generated=$(docker run --rm -i -v "$PWD/.env:/input:ro" node:24.11.1-bookworm-slim node -e '
      const fs = require("node:fs");
      const keys = /^(DB_ROOT_PASSWORD|DB_RUNTIME_PASSWORD|DB_MIGRATION_PASSWORD|JWT_SECRET)=\r?$/gm;
      process.stdout.write(fs.readFileSync("/input", "utf8").replace(keys, (_, key) =>
        key + "=" + require("node:crypto").randomBytes(32).toString("hex")));
    ')
    tmp=$(mktemp .env.XXXXXX)
    trap 'rm -f "$tmp"' EXIT
    printf '%s\n' "$generated" > "$tmp"
    mv "$tmp" .env
fi
exec sh scripts/start.sh
