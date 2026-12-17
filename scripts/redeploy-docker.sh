#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/docker/docker-compose.yml"

if [ ! -f "$COMPOSE_FILE" ]; then
  echo "ERRO: docker-compose.yml não encontrado em $COMPOSE_FILE" >&2
  exit 1
fi

echo "==> Redeploy do WildFly"
docker compose \
  --project-directory "$ROOT_DIR/docker" \
  -f "$COMPOSE_FILE" \
  up -d --build --force-recreate --no-deps wildfly
