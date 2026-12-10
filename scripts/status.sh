#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose ps --all
for name in backend admin supplier; do
    port=$(docker compose port "$name" "$([ "$name" = backend ] && echo 5000 || echo 8080)" 2>/dev/null) || continue
    case "$port" in 0.0.0.0:*) port="127.0.0.1:${port##*:}";; esac
    printf '%s  http://%s%s\n' "$name" "$port" "$([ "$name" != backend ] || echo /api/v1/health)"
done
