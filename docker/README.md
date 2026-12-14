# Docker (SIGEU)

Configuração para rodar o SIGEU com **WildFly + PostgreSQL** em containers.

## Versões

- **WildFly 26.1.1.Final** (Java 8)
- **PostgreSQL 16**

## Pré-requisito: gerar o WAR

O build context do Compose é a própria pasta `docker/`. O `scripts/build.sh` gera o WAR e o copia para `docker/sigeu/target/sigeu.war`, de onde o Dockerfile faz o `COPY`.

```bash
# na raiz do projeto
./scripts/build.sh
```

> Observação: o `npm run build` do frontend é necessário para embutir a UI em `/app/` no WAR (o `build.sh` já faz isso).

## Configuração

- Copie/ajuste `docker/.env_sigeu` (base: `.env_sigeu.example`) com senha/URL/opções.
- O entrypoint gera `/etc/sigeu/config.properties` e configura o datasource `java:/sigeu` a partir do `.env_sigeu`.

## Subir

```bash
cd docker
docker compose up -d --build
```

Acessos:

- Interface React: http://localhost:8080/app/
- Interface antiga (JSF): http://localhost:8080/Login.xhtml
- API REST: http://localhost:8080/api
- Console WildFly: http://localhost:9990
- PostgreSQL (host): `localhost:5433`

## Banco de dados

O banco **não** é criado/importado automaticamente. Crie/restaure manualmente a partir de um backup.

Exemplo (dump local -> container):

```bash
docker compose stop wildfly
docker exec sigeu-db sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" -O "$POSTGRES_USER" "$POSTGRES_DB"'
docker exec -i sigeu-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < ../sigeu.sql
docker compose start wildfly
```

Também existe o helper `scripts/db-local-to-docker.sh` (requer `pg_dump` local).

## Notas

- **Login admin local**: funciona sem LDAP (usuário `admin`, senha = a da pessoa `id_pessoa=1` no banco).
- **LDAP/SMTP**: dependem de rede/acesso externo e das configurações do banco/ambiente.
- O console de gerenciamento do WildFly (9990) não tem usuário criado. Se precisar: `docker compose exec wildfly /opt/jboss/wildfly/bin/add-user.sh`.
- Uploads persistem no volume `sigeu_upload` (`/var/sigeu_upload`).
