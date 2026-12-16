#!/usr/bin/env bash
#
# Gera o WAR completo do SIGEU, incluindo a interface React em /app.
# O Node.js é usado apenas nesta etapa de build; em runtime tudo é servido
# pelo WildFly.
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JAVA8_HOME="${JAVA8_HOME:-/usr/local/jdk1.8.0_202}"
JAVA11_HOME="${JAVA11_HOME:-/usr/lib/jvm/java-11-openjdk-amd64}"

cd "$ROOT_DIR/sigeu"
PROJECT_VERSION="$(sed -n 's:^[[:space:]]*<version>\([^<]*\)</version>[[:space:]]*$:\1:p' pom.xml | head -n 1)"
if [ -z "$PROJECT_VERSION" ]; then
  echo "ERRO: não foi possível obter a versão do projeto no pom.xml." >&2
  exit 1
fi
export VITE_APP_VERSION="$PROJECT_VERSION"
echo "==> Versão do projeto: $PROJECT_VERSION"

if [ -x "$JAVA8_HOME/bin/javac" ]; then
  BUILD_JAVA_HOME="$JAVA8_HOME"
elif [ -x "$JAVA11_HOME/bin/javac" ]; then
  BUILD_JAVA_HOME="$JAVA11_HOME"
else
  echo "ERRO: JDK 8 ou 11 não encontrado." >&2
  echo "Defina JAVA8_HOME ou JAVA11_HOME apontando para um JDK compatível com o WildFly." >&2
  exit 1
fi

echo "==> Compilando a interface React"
cd "$ROOT_DIR/frontend"
if [ -f package-lock.json ]; then
  npm ci
else
  npm install
fi
npm run build

echo "==> Empacotando o WAR com JAVA_HOME=$BUILD_JAVA_HOME"
cd "$ROOT_DIR/sigeu"
if [ "${MAVEN_OFFLINE:-1}" = "1" ]; then
  JAVA_HOME="$BUILD_JAVA_HOME" mvn -o clean package
else
  JAVA_HOME="$BUILD_JAVA_HOME" mvn clean package
fi

# Prepara o build context do Docker (pasta docker/): o Dockerfile copia de lá.
mkdir -p "$ROOT_DIR/docker/sigeu/target"
cp "$ROOT_DIR/sigeu/target/sigeu.war" "$ROOT_DIR/docker/sigeu/target/sigeu.war"

echo
echo "WAR gerado: $ROOT_DIR/sigeu/target/sigeu.war"
echo "WAR no build context Docker: $ROOT_DIR/docker/sigeu/target/sigeu.war"
echo "Publique no WildFly com: ./scripts/wildfly.sh deploy"
