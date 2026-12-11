#!/usr/bin/env bash
set -e

# O schema base do SIGEU (sigeu_v000001.sql) foi salvo com encoding Latin1/Windows-1252.
# Forçamos o client_encoding para importar corretamente em um banco UTF8.
echo "Applying SIGEU base schema (PGCLIENTENCODING=LATIN1)..."
PGCLIENTENCODING=LATIN1 psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f /docker-init/sigeu_v000001.sql
echo "SIGEU base schema applied."
