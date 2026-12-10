#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
docker compose config --quiet
docker compose up --build --wait --wait-timeout 300
sh scripts/status.sh
