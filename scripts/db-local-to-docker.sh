#!/usr/bin/env bash
# Exporta o banco PostgreSQL local e importa no banco do container Docker do SIGEU.
#
# Uso:
#   ./scripts/db-local-to-docker.sh
#
# Pré-requisitos:
#   - pg_dump instalado localmente
#   - container do banco no ar (docker compose up -d db)
#
# Variáveis (opcionais):
#   LOCAL_DB_HOST     (default: localhost)
#   LOCAL_DB_PORT     (default: 5432)
#   LOCAL_DB_NAME     (default: sigeu)
#   LOCAL_DB_USER     (default: sigeu)
#   LOCAL_DB_PASSWORD (default: sigeu)
#   DOCKER_DB_NAME    (default: sigeu)
#   DOCKER_DB_USER    (default: sigeu)
#   COMPOSE_FILE      (default: <raiz>/docker/docker-compose.yml)
#   DB_SERVICE        (default: db)
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="${COMPOSE_FILE:-$ROOT_DIR/docker/docker-compose.yml}"
DB_SERVICE="${DB_SERVICE:-db}"

LOCAL_DB_HOST="${LOCAL_DB_HOST:-localhost}"
LOCAL_DB_PORT="${LOCAL_DB_PORT:-5432}"
LOCAL_DB_NAME="${LOCAL_DB_NAME:-sigeu}"
LOCAL_DB_USER="${LOCAL_DB_USER:-sigeu}"
LOCAL_DB_PASSWORD="${LOCAL_DB_PASSWORD:-sigeu}"

DOCKER_DB_NAME="${DOCKER_DB_NAME:-sigeu}"
DOCKER_DB_USER="${DOCKER_DB_USER:-sigeu}"

command -v pg_dump >/dev/null || { echo "ERRO: pg_dump não encontrado no PATH." >&2; exit 1; }
command -v docker >/dev/null || { echo "ERRO: docker não encontrado no PATH." >&2; exit 1; }

echo "==> Verificando container '$DB_SERVICE'..."
if ! docker compose -f "$COMPOSE_FILE" ps --status running --services | grep -qx "$DB_SERVICE"; then
  echo "ERRO: o serviço '$DB_SERVICE' não está em execução. Suba com:" >&2
  echo "  docker compose -f \"$COMPOSE_FILE\" up -d $DB_SERVICE" >&2
  exit 1
fi

echo "==> Limpando banco Docker ($DOCKER_DB_NAME) para receber o dump..."
docker compose -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" \
  psql -U "$DOCKER_DB_USER" -d "$DOCKER_DB_NAME" -v ON_ERROR_STOP=1 <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE;
CREATE SCHEMA public;
SQL

echo "==> Exportando banco local ${LOCAL_DB_NAME}@${LOCAL_DB_HOST}:${LOCAL_DB_PORT} e importando no Docker..."
PGPASSWORD="$LOCAL_DB_PASSWORD" pg_dump \
  -h "$LOCAL_DB_HOST" -p "$LOCAL_DB_PORT" \
  -U "$LOCAL_DB_USER" -d "$LOCAL_DB_NAME" \
  --no-owner --no-privileges \
| docker compose -f "$COMPOSE_FILE" exec -T "$DB_SERVICE" \
    psql -U "$DOCKER_DB_USER" -d "$DOCKER_DB_NAME" -v ON_ERROR_STOP=1

echo "==> Concluído. Banco local importado no container Docker."
