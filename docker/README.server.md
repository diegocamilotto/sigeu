# Deploy do SIGEU no servidor (junto com GLPI/proxy)

Este arquivo descreve **o que adicionar** no `docker-compose.yml` do servidor que já roda o proxy + GLPI.
Use o trecho pronto em `docker/docker-compose-server.yml`.

## 1) Preparar os arquivos

No servidor (raiz do projeto/copiar do conteúdo de `docker/`, ex.: `/opt/docker`):

```bash
cd /opt/docker
cp .env_sigeu.example .env_sigeu
# edite .env_sigeu: defina POSTGRES_PASSWORD forte e SIGEU_URL=https://seu-dominio
```

> `env_file` **não** participa da interpolação `${...}` do Compose. Por isso o trecho do servidor não usa `${...}`.

Gere o WAR **antes** de subir o compose e deixe-o em `/opt/docker/sigeu/target/sigeu.war`:

```bash
# Exemplo: se o projeto Maven estiver em /opt/docker/sigeu
cd /opt/docker/sigeu
mvn -o -DskipTests package
# ou copie o sigeu/target/sigeu.war gerado na sua máquina para /opt/docker/sigeu/target/
```

O Compose faz o build da imagem `sigeu-utfpr` automaticamente. Confirme o buildx:

```bash
docker buildx version
```

Confira os caminhos:

```bash
test -f /opt/docker/sigeu/Dockerfile
test -f /opt/docker/sigeu/target/sigeu.war
```

## 2) Adicionar serviços ao docker-compose do servidor

Cole o conteúdo de `docker/docker-compose-server.yml` dentro do `docker-compose.yml` do servidor e acrescente os volumes:

```yaml
volumes:
  # ...volumes já existentes (glpi_*, db_data, letsencrypt)...
  sigeu_pgdata:
  sigeu_upload:
```

Pontos importantes:
- O SIGEU usa **PostgreSQL** (`sigeu-db`), separado do MySQL do GLPI.
- **Não exponha** 8080/5432 no host; o acesso entra pelo `proxy`.
- `SIGEU_URL` deve ser a URL pública (https).
- A imagem `sigeu-utfpr:latest` é buildada automaticamente pelo Compose (`build:` + `pull_policy: build`).

## 3) Subir e criar o banco manualmente

```bash
cd /opt/docker
docker compose up -d --build sigeu-db sigeu
```

O banco **não** é criado/importado automaticamente. Restaure o backup manualmente:

```bash
# exemplo: importar sigeu.sql
docker exec -i sigeu-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < /caminho/sigeu.sql
```

Se precisar recriar do zero:

```bash
docker compose stop sigeu
docker exec sigeu-db sh -c 'dropdb -U "$POSTGRES_USER" --if-exists --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" -O "$POSTGRES_USER" "$POSTGRES_DB"'
docker exec -i sigeu-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < /caminho/sigeu.sql
docker compose start sigeu
```

## 4) Proxy reverso (Apache do container `proxy`)

Crie um VirtualHost (em `./proxy/conf/httpd-vhosts.conf`) encaminhando para o WildFly:

```apache
<VirtualHost *:80>
    ServerName sigeu2.dv.utfpr.edu.br

    Alias /.well-known/acme-challenge/ /var/www/certbot/.well-known/acme-challenge/
    <Directory "/var/www/certbot/.well-known/acme-challenge/">
        Options None
        AllowOverride None
        Require all granted
    </Directory>

    RewriteEngine On
    RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]
</VirtualHost>

<VirtualHost *:443>
    ServerName sigeu2.dv.utfpr.edu.br

    SSLEngine on
    SSLCertificateFile    /etc/letsencrypt/live/sigeu2.dv.utfpr.edu.br/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/sigeu2.dv.utfpr.edu.br/privkey.pem

    ProxyPreserveHost On
    RequestHeader set X-Forwarded-Proto "https"
    RequestHeader set X-Forwarded-Port "443"

    ProxyPass        / http://sigeu:8080/
    ProxyPassReverse / http://sigeu:8080/
</VirtualHost>
```

Emita o certificado e recarregue o proxy:

```bash
docker compose run --rm certbot certonly --webroot -w /var/www/certbot -d sigeu2.dv.utfpr.edu.br
docker compose exec proxy httpd -t
docker compose exec proxy httpd -k graceful
```

Acesso: `https://sigeu2.dv.utfpr.edu.br/app/` (legado: `/Login.xhtml`, API: `/api`).

## Notas

- Migrações em `sigeu/src/br/edu/utfpr/dv/sigeu/dbversion/` **não são automáticas**.
- Config/segredos ficam no `.env_sigeu` (não commitar). Uploads persistem no volume `sigeu_upload`.
