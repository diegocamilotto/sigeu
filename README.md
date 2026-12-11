# SIGEU
Repositório oficial do SIGEU

O repositório compreende apenas os códigos fontes do projeto SIGEU e aplicativos correlatos

SIGEU:
- Java JDK 1.8
- Wildfly 26
- Eclipse 2022
  - EGit plugin
  - Maven Plugin
  
NOTA: Existem dependências via maven do projeto https://github.com/adamitj/oss-adamiworks que precisam ser satisfeitas.

## Interface React (nova)

A pasta `frontend/` contém a nova interface em React + TypeScript + Vite, que consome a API REST
adicionada em `/api`. A interface JSF/PrimeFaces original continua disponível e não foi alterada.

O build de produção da interface React é empacotado dentro do próprio WAR e servido pelo WildFly em
`http://localhost:8080/app/`. **Não é necessário manter um servidor Node em execução**: o Node é usado
apenas para gerar os arquivos estáticos durante o build.

### Build e publicação

```bash
./scripts/build.sh          # gera frontend/dist e sigeu/target/sigeu.war
./scripts/wildfly.sh start  # inicia o WildFly
./scripts/wildfly.sh deploy # publica o WAR no WildFly em execução
```

Se as dependências Maven ainda não estiverem no cache local, use `MAVEN_OFFLINE=0 ./scripts/build.sh`.

Ou, manualmente:

```bash
cd frontend && npm ci && npm run build
cd ../sigeu && JAVA_HOME=/usr/local/jdk1.8.0_202 mvn -o clean package
```

Use JDK 8 ou 11 para compilar. O JDK 21 gera um atributo `MethodParameters` incompatível com o
WildFly em execução com JDK 8.

### Acessos

- Interface React: `http://localhost:8080/app/`
- Interface antiga JSF: `http://localhost:8080/Login.xhtml`
- API REST: `http://localhost:8080/api`

### Escopo: interface nova x interface antiga

A interface React cobre apenas o fluxo de reservas (login, disponibilidade, criação, agenda,
cancelamento e autorização). **Os cadastros administrativos do menu Administração não foram migrados**
e continuam disponíveis somente na interface JSF antiga. O acesso é feito pelo link
**"Abrir interface antiga"** no rodapé da interface nova, seguido do login e do menu Administração.

| Cadastro | Tela na interface antiga |
| --- | --- |
| Instituição | `/admin/PesquisaInstituicao.xhtml` |
| Campus | `/admin/PesquisaCampus.xhtml` |
| Servidor LDAP | `/admin/PesquisaLdapServer.xhtml` |
| Pessoa | `/admin/PesquisaPessoa.xhtml` |
| Professor | `/admin/PesquisaProfessor.xhtml` |
| Categoria de Item de Reserva | `/admin/PesquisaCategoriaItemReserva.xhtml` |
| Item de Reserva (Recurso) | `/admin/PesquisaItemReserva.xhtml` |
| Tipo de Reserva | `/admin/PesquisaTipoReserva.xhtml` |
| Feriados | `/admin/PesquisaFeriado.xhtml` |
| Período Letivo | `/admin/PesquisaPeriodoLetivo.xhtml` |
| Reservas (administração) | `/admin/ReservaAdmin.xhtml` |

As regras de visibilidade do menu continuam as mesmas do JSF: Instituição, Campus, Servidor LDAP e
Reservas (administração) aparecem apenas para a pessoa `id_pessoa = 1`; os demais itens, para qualquer
usuário com perfil de administrador.

A API REST **não expõe escrita** para esses cadastros. Os endpoints `/api/catalog/*` são somente
leitura, filtram registros ativos e existem para apoiar os formulários de reserva — não substituem as
telas de administração. Uma futura migração deve criar endpoints de CRUD (incluindo listagem de
registros inativos) antes das páginas React correspondentes.

### Autenticação LDAP no campus DV

O servidor LDAP `ldapslave-dv.utfpr.edu.br:636` só oferece a cifra
`TLS_RSA_WITH_AES_256_CBC_SHA256`. O JDK 11.0.33 e superiores desabilitam `TLS_RSA_*` por padrão,
o que faz o servidor encerrar o handshake com `Remote host terminated the handshake`.

Para não afrouxar as demais restrições do JDK, o `scripts/wildfly.sh` gera
`standalone/configuration/sigeu-java.security` a partir do `java.security` da JDK em uso, removendo
apenas `TLS_RSA_*` da lista `jdk.tls.disabledAlgorithms`, e inicia o WildFly com
`-Djava.security.properties=<arquivo>`. Se o WildFly for iniciado pelo Eclipse/JBoss Tools, inclua a
mesma opção na configuração do servidor.

O certificado do LDAP é emitido para `ldapslave-dv.utfpr.edu.br`, mas a configuração original
apontava para `ldap.dv.utfpr.edu.br`. O nome em `ldap_server.host` precisa corresponder ao
certificado (ou a infraestrutura precisa emitir um certificado com SAN para `ldap.dv.utfpr.edu.br`).
No banco local:

```sql
UPDATE ldap_server
   SET host = 'ldapslave-dv.utfpr.edu.br'
 WHERE host = 'ldap.dv.utfpr.edu.br';
```

Se for obrigatório manter `ldap.dv.utfpr.edu.br`, adicione
`-Dcom.sun.jndi.ldap.object.disableEndpointIdentification=true` ao `JAVA_OPTS` do WildFly, ciente
de que isso desabilita a verificação do nome do certificado.

### Usuário admin local

O usuário `admin` é local: o `LoginService` o identifica pelo texto exato `admin` (sem `@`) e usa a
pessoa de `id_pessoa = 1`, sem consultar o LDAP. Se for informado o e-mail dessa pessoa
(`derdi-dv@utfpr.edu.br`), o fluxo normal é usado e a autenticação vai para o LDAP.

Para redefinir a senha local (o sistema armazena MD5):

```sql
UPDATE pessoa
   SET senha_md5 = md5('NovaSenha')
 WHERE id_pessoa = 1;
```

### Parar e iniciar o WildFly

```bash
./scripts/wildfly.sh status
./scripts/wildfly.sh stop
./scripts/wildfly.sh start
./scripts/wildfly.sh restart
./scripts/wildfly.sh log
```

Se o WildFly foi iniciado pelo Eclipse/JBoss Tools, ele também é encontrado pelo script. O erro mais
comum ao iniciar manualmente é a porta 8080 já estar ocupada por essa instância do Eclipse: pare-a
pela view `Servers` do Eclipse ou execute `./scripts/wildfly.sh stop` antes de iniciar.

O `stop` aguarda 30 segundos pelo desligamento graceful. Se houver uma conexão LDAP/e-mail pendente,
ele encerra o processo à força para não deixar as portas presas. Ajuste o tempo com
`STOP_TIMEOUT=60 ./scripts/wildfly.sh stop`, se necessário.

### Desenvolvimento com Vite (opcional)

```bash
cd frontend
npm install
npm run dev
```

Acesse `http://localhost:5173`. O Vite encaminha `/api` para `http://localhost:8080`. Esse modo é
apenas para desenvolvimento; a publicação normal continua sendo feita pelo WildFly em `/app/`.

Detalhes de execução, build e endpoints estão em [`frontend/README.md`](frontend/README.md).
