#!/usr/bin/env bash
#
# Compila o projeto e, se a compilação for concluída com sucesso,
# redeploya o WAR no container WildFly.
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

"$SCRIPT_DIR/build.sh"
"$SCRIPT_DIR/redeploy-docker.sh"

echo
echo "==> Build e redeploy concluídos com sucesso."
