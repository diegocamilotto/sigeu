#!/usr/bin/env bash
#
# Start/stop manual do WildFly do SIGEU.
#
# Uso:
#   ./scripts/wildfly.sh start
#   ./scripts/wildfly.sh stop
#   ./scripts/wildfly.sh restart
#   ./scripts/wildfly.sh status
#   ./scripts/wildfly.sh log
#   ./scripts/wildfly.sh deploy [caminho-do-war]
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WILDFLY_HOME="${WILDFLY_HOME:-/usr/local/wildfly-26.1.1.Final}"
WILDFLY_HOME="${WILDFLY_HOME%/}"
JAVA8_HOME="${JAVA8_HOME:-/usr/local/jdk1.8.0_202}"
JAVA11_HOME="${JAVA11_HOME:-/usr/lib/jvm/java-11-openjdk-amd64}"
DEFAULT_WAR="$ROOT_DIR/sigeu/target/sigeu.war"

choose_java() {
  if [ -n "${WILDFLY_JAVA_HOME:-}" ] && [ -x "$WILDFLY_JAVA_HOME/bin/java" ]; then
    echo "$WILDFLY_JAVA_HOME"
  elif [ -x "$JAVA11_HOME/bin/java" ]; then
    echo "$JAVA11_HOME"
  elif [ -x "$JAVA8_HOME/bin/java" ]; then
    echo "$JAVA8_HOME"
  else
    echo "ERRO: JDK 8 ou 11 não encontrado. Defina WILDFLY_JAVA_HOME." >&2
    exit 1
  fi
}

find_pids() {
  ps -eo pid=,args= | awk -v home="$WILDFLY_HOME" '
    index($0, "org.jboss.as.standalone") > 0 && index($0, "jboss.home.dir=" home) > 0 {
      print $1
    }
  '
}

show_ports() {
  ss -ltnp 2>/dev/null | grep -E ':(8080|9990)\b' || true
}

port_in_use() {
  ss -ltn 2>/dev/null | grep -qE ':(8080|9990)\b'
}

app_ready() {
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' http://localhost:8080/Login.xhtml 2>/dev/null || true)"
  [ "$code" = "200" ]
}

# O LDAP do campus DV só oferece cifras TLS_RSA_* (AES256-SHA256). O JDK 11
# recente desabilita essas cifras por padrão, o que faz o servidor encerrar o
# handshake. Gera um java.security apenas com essa lista ajustada, preservando
# todas as demais restrições do JDK.
prepare_java_security() {
  local java_home="$1"
  local src=""
  local out="$WILDFLY_HOME/standalone/configuration/sigeu-java.security"
  local tmp="$out.tmp"

  if [ -f "$java_home/conf/security/java.security" ]; then
    src="$java_home/conf/security/java.security"
  elif [ -f "$java_home/jre/lib/security/java.security" ]; then
    src="$java_home/jre/lib/security/java.security"
  else
    return 1
  fi

  if ! awk '
    /^[[:space:]]*jdk\.tls\.disabledAlgorithms[[:space:]]*=/ {
      line = $0
      while (line ~ /\\[[:space:]]*$/) {
        sub(/\\[[:space:]]*$/, "", line)
        if (getline nextline) {
          line = line " " nextline
        } else {
          break
        }
      }
      print line
      found = 1
      exit
    }
    END { if (!found) exit 1 }
  ' "$src" > "$tmp"; then
    rm -f "$tmp"
    return 1
  fi

  sed -E 's/[[:space:]]*TLS_RSA_\*[[:space:]]*,?//g; s/,[[:space:]]*,/,/g; s/,[[:space:]]*$//' "$tmp" > "$out"
  rm -f "$tmp"

  if [ -s "$out" ]; then
    echo "$out"
  else
    rm -f "$out"
    return 1
  fi
}

wait_for_shutdown() {
  local pids="$1"
  local timeout="${2:-120}"
  local remaining=""
  local pid

  for _ in $(seq 1 "$timeout"); do
    remaining=""
    for pid in $pids; do
      if kill -0 "$pid" 2>/dev/null; then
        remaining="$remaining $pid"
      fi
    done
    if [ -z "$remaining" ]; then
      return 0
    fi
    sleep 1
  done

  return 1
}

start_server() {
  local running
  running="$(find_pids)"

  if [ -n "$running" ]; then
    echo "WildFly já está em execução (PID: $(echo $running | tr '\n' ' '))."
    return 0
  fi

  if port_in_use; then
    echo "ERRO: a porta 8080 e/ou 9990 já está em uso por outro processo." >&2
    echo "Provavelmente é o WildFly iniciado pelo Eclipse/JBoss Tools." >&2
    show_ports >&2
    echo >&2
    echo "Pare esse servidor pela view 'Servers' do Eclipse ou execute:" >&2
    echo "  ./scripts/wildfly.sh stop" >&2
    return 1
  fi

  local runtime_java
  runtime_java="$(choose_java)"

  local security_props=""
  security_props="$(prepare_java_security "$runtime_java" || true)"

  local java_opts="${JAVA_OPTS:-}"
  if [ -z "$java_opts" ]; then
    java_opts="-Xms64m -Xmx512m -XX:MetaspaceSize=96M -XX:MaxMetaspaceSize=256m -Djava.net.preferIPv4Stack=true -Djboss.modules.system.pkgs=org.jboss.byteman -Djava.awt.headless=true"
  fi
  if [ -n "$security_props" ]; then
    java_opts="$java_opts -Djava.security.properties=$security_props"
  fi

  echo "Iniciando WildFly em $WILDFLY_HOME"
  echo "JAVA_HOME=$runtime_java"
  if [ -n "$security_props" ]; then
    echo "Segurança TLS: $security_props"
  fi
  mkdir -p "$WILDFLY_HOME/standalone/log"

  (
    cd "$WILDFLY_HOME"
    JAVA_HOME="$runtime_java" JAVA_OPTS="$java_opts" setsid nohup ./bin/standalone.sh \
      > "$WILDFLY_HOME/standalone/log/console.log" 2>&1 < /dev/null &
    echo $! > "$WILDFLY_HOME/standalone/log/console.pid"
  )

  local launcher
  launcher="$(cat "$WILDFLY_HOME/standalone/log/console.pid")"

  for _ in $(seq 1 120); do
    if app_ready; then
      echo
      echo "WildFly iniciado com sucesso."
      echo "Interface React:  http://localhost:8080/app/"
      echo "Interface antiga: http://localhost:8080/Login.xhtml"
      echo "Log:              $WILDFLY_HOME/standalone/log/server.log"
      return 0
    fi
    if ! kill -0 "$launcher" 2>/dev/null; then
      echo "Falha ao iniciar o WildFly. Últimas linhas do console:" >&2
      tail -40 "$WILDFLY_HOME/standalone/log/console.log" >&2 || true
      return 1
    fi
    sleep 1
  done

  echo "Timeout aguardando a aplicação responder. Veja o log:" >&2
  echo "  tail -100 $WILDFLY_HOME/standalone/log/console.log" >&2
  return 1
}

stop_server() {
  local pids
  local stop_timeout="${STOP_TIMEOUT:-30}"
  pids="$(find_pids)"

  if [ -z "$pids" ]; then
    echo "WildFly não está em execução."
    if port_in_use; then
      echo "Atenção: as portas 8080/9990 estão em uso por outro processo:"
      show_ports
    fi
    return 0
  fi

  echo "Parando WildFly (PID: $(echo $pids | tr '\n' ' '))..."
  kill -TERM $pids

  if wait_for_shutdown "$pids" "$stop_timeout"; then
    echo "WildFly parado."
    return 0
  fi

  echo "O desligamento graceful não concluiu em ${stop_timeout}s."
  echo "Isso costuma ocorrer quando há uma conexão LDAP/e-mail pendente."
  echo "Encerrando o processo à força..."

  kill -KILL $pids 2>/dev/null || true
  if wait_for_shutdown "$pids" 10; then
    echo "WildFly encerrado à força."
    return 0
  fi

  echo "ERRO: não foi possível encerrar o WildFly." >&2
  show_ports >&2
  return 1
}

show_status() {
  local pids
  pids="$(find_pids)"

  if [ -n "$pids" ]; then
    echo "WildFly em execução (PID: $(echo $pids | tr '\n' ' '))."
  else
    echo "WildFly parado."
  fi

  if port_in_use; then
    echo "Portas em uso:"
    show_ports
  else
    echo "Portas 8080 e 9990 livres."
  fi
}

deploy_war() {
  local war="${1:-$DEFAULT_WAR}"
  local runtime_java
  runtime_java="$(choose_java)"

  if [ ! -f "$war" ]; then
    echo "ERRO: WAR não encontrado em $war" >&2
    echo "Execute primeiro: ./scripts/build.sh" >&2
    return 1
  fi

  if [ -z "$(find_pids)" ]; then
    echo "ERRO: o WildFly não está em execução. Inicie com ./scripts/wildfly.sh start" >&2
    return 1
  fi

  echo "Publicando $war ..."
  JAVA_HOME="$runtime_java" "$WILDFLY_HOME/bin/jboss-cli.sh" --connect \
    --command="deploy --force $war"
}

case "${1:-}" in
  start)
    start_server
    ;;
  stop)
    stop_server
    ;;
  restart)
    stop_server
    start_server
    ;;
  status)
    show_status
    ;;
  log)
    tail -f "$WILDFLY_HOME/standalone/log/server.log"
    ;;
  deploy)
    deploy_war "${2:-}"
    ;;
  *)
    echo "Uso: $0 {start|stop|restart|status|log|deploy [war]}" >&2
    exit 1
    ;;
esac
