# Docker (SIGEU)

Configuração para rodar o SIGEU com **WildFly + PostgreSQL** em containers.

## Versões (alinhadas ao ambiente atual)

- **WildFly 26.1.1.Final** (imagem `quay.io/wildfly/wildfly:26.1.1.Final`, mesma versão usada localmente)
- **PostgreSQL 16** (compatível com o cluster local em uso; o driver/jdbc e o dialeto do projeto também funcionam com versões 9+)
- **Java 8** (runtime do WildFly na imagem 26.1.1.Final)

## Pré-requisito: gerar o WAR

O Dockerfile do WildFly copia o WAR já gerado (`sigeu/target/sigeu.war`).

```bash
# na raiz do projeto
./scripts/build.sh          # ou o build Maven equivalente (gera sigeu/target/sigeu.war)
```

> Observação: o `npm run build` do frontend é necessário para embutir a UI em `/app/` no WAR (o `build.sh` já faz isso).

## Subir

```bash
cd docker
docker compose up -d --build
```

Acessos:

- Interface React: http://localhost:8080/app/
- Interface antiga (JSF): http://localhost:8080/Login.xhtml
- API REST: http://localhost:8080/api
- Console WildFly: http://localhost:9990 (não expõe usuário por padrão; ver nota abaixo)
- PostgreSQL (host): `localhost:5433` (mapeado para evitar conflito com um Postgres local na 5432)

## Banco de dados

- O container `db` cria o banco `sigeu` (user/senha `sigeu`/`sigeu`).
- Na **primeira inicialização** (volume vazio), o compose aplica `sigeu/src/main/resources/sqlquery/sigeu_v000001.sql` como schema base (montado em `/docker-entrypoint-initdb.d/`).
- Os scripts de evolução ficam em `sigeu/src/br/edu/utfpr/dv/sigeu/dbversion/` (v1.0.5 ... v1.5.0). **Eles não são aplicados automaticamente** — se você precisar de uma versão de schema mais nova, aplique-os manualmente no banco (na ordem), por exemplo:

```bash
docker compose exec -T db psql -U sigeu -d sigeu < ../sigeu/src/br/edu/utfpr/dv/sigeu/dbversion/sigeu_v1.5.0.sql
```

- Para usar um **dump existente** em vez do schema base: comente o bind do `sigeu_v000001.sql` no `docker-compose.yml` e restaure o dump no volume (ex.: `docker compose exec -T db psql -U sigeu -d sigeu < dump.sql`).

## Configuração da aplicação

- `docker/config/config.properties` é montado em `/etc/sigeu/config.properties` (caminho lido por `br.edu.utfpr.dv.sigeu.config.Config`).
- O datasource JTA `java:/sigeu` (usado pelo `persistence.xml`) é criado no WildFly no build da imagem, apontando para o serviço `db` (ajustável via `SIGEU_DB_URL/USER/PASSWORD` no compose).
- Uploads persistem no volume `sigeu_upload` (montado em `/var/sigeu_upload`).

## Notas / limitações conhecidas

- **Login admin local**: funciona sem LDAP (usuário `admin`, senha = a da pessoa `id_pessoa=1` no banco). O schema base pode não conter esse registro — crie/ajuste conforme seu ambiente/dump.
- **LDAP/SMTP**: dependem de rede/acesso externo e das configurações (tabelas `ldap_server`/`mail_server` e `config.properties`). Em Docker, aponte para hosts acessíveis a partir do container.
- O console de gerenciamento do WildFly (9990) não tem usuário criado. Se precisar: `docker compose exec wildfly /opt/jboss/wildfly/bin/add-user.sh`.
- O erro `jdk.disabled.namedCurves` reportado ao rodar pelo Eclipse é típico de incompatibilidade JDK/JVM (curvas TLS desabilitadas na JVM usada pelo Eclipse) e **não** é um problema do código da aplicação; rodar no container (Java 8 da imagem WildFly 26) evita esse descompasso.
