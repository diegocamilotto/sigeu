# SIGEU - Interface React

Interface web nova do SIGEU, construída em React + TypeScript + Vite. Ela usa a API REST adicionada
ao projeto Java em `/api` e mantém a interface JSF/PrimeFaces original funcionando normalmente.

## Como funciona

Em produção, o build da interface é empacotado dentro do WAR do SIGEU e servido pelo próprio WildFly
em `/app/`. O Node.js é usado **apenas no build** para gerar os arquivos estáticos; não é necessário
manter Vite, Node ou qualquer proxy reverso em execução.

| Recurso | URL |
| --- | --- |
| Interface React | `http://localhost:8080/app/` |
| Interface JSF antiga | `http://localhost:8080/Login.xhtml` |
| API REST | `http://localhost:8080/api` |

O `SpaFilter`, registrado no `web.xml`, devolve o `index.html` para as rotas do React Router, o que
permite acessar diretamente URLs como `/app/reservas/nova` ou `/app/agenda`.

## Pré-requisitos

- Node.js 18 ou superior (somente para build/desenvolvimento)
- JDK 8 ou 11 e Maven para compilar o projeto Java
- WildFly 26 para executar o SIGEU

## Build e publicação

Na raiz do repositório:

```bash
./scripts/build.sh          # npm ci + build do frontend + mvn package
./scripts/wildfly.sh start  # inicia o WildFly, se ainda não estiver rodando
./scripts/wildfly.sh deploy # publica sigeu/target/sigeu.war
```

Ou manualmente:

```bash
cd frontend
npm ci
npm run build

cd ../sigeu
JAVA_HOME=/usr/local/jdk1.8.0_202 mvn -o clean package
```

O `pom.xml` inclui `frontend/dist` no WAR como a pasta `app/`. Depois, publique o WAR no WildFly.
Use JDK 8 ou 11 no Maven; o JDK 21 pode gerar classes com `MethodParameters` que o WildFly em JDK 8
não consegue carregar.

## Desenvolvimento com Vite

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Abra `http://localhost:5173`.

O Vite encaminha todas as chamadas de `/api` para `http://localhost:8080` (ou para a URL definida em
`SIGEU_BACKEND_URL`). O cookie de sessão do backend é usado também pela interface nova, então o login
feito nela é válido para a interface antiga e vice-versa.

A interface antiga continua disponível em `http://localhost:8080/Login.xhtml`.

## Configuração

| Variável | Uso | Padrão |
| --- | --- | --- |
| `SIGEU_BACKEND_URL` | Backend do proxy do Vite em desenvolvimento | `http://localhost:8080` |
| `SIGEU_BASE_PATH` | Caminho público do build de produção | `/app/` |
| `VITE_LEGACY_URL` | Link para a interface JSF antiga | `/Login.xhtml` em produção e `http://localhost:8080/Login.xhtml` em desenvolvimento |

## Funcionalidades

- Login e logout com a mesma sessão HTTP da interface JSF
- Painel inicial com agenda do dia, próximas reservas e pendências de autorização
- Consulta de disponibilidade por categoria, data e horário
- Criação de reserva normal ou semanal (quando o usuário tem a permissão `RESERVA_SEMANAL`)
- Seleção opcional de outro usuário e e-mail de notificação para administradores
- Listagem e cancelamento das próprias reservas
- Agenda diária com filtros de categoria, recurso e tipo
- Autorização ou recusa de reservas pendentes

## Cadastros administrativos (interface antiga)

Esta interface cobre apenas o fluxo de reservas. Os cadastros do menu **Administração** não foram
migrados: continuam na interface JSF, acessível pelo link **"Abrir interface antiga"** no rodapé ou
por `http://localhost:8080/Login.xhtml`, com a mesma sessão do React.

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

A API REST não possui endpoints de escrita para esses cadastros. Os endpoints `/api/catalog/*` são
somente leitura, retornam apenas registros ativos e servem aos formulários de reserva. Para migrar a
administração para o React, primeiro é necessário criar os endpoints de CRUD (com listagem de
registros inativos) e depois as páginas correspondentes.

## API utilizada

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/api/auth/login` | Autentica e cria a sessão |
| GET | `/api/auth/me` | Usuário da sessão |
| POST | `/api/auth/logout` | Encerra a sessão |
| GET | `/api/catalog/campus` | Campus da sessão |
| GET | `/api/catalog/categories` | Categorias ativas |
| GET | `/api/catalog/items` | Recursos ativos (`categoryId`, `q`) |
| GET | `/api/catalog/reservation-types` | Tipos de reserva ativos |
| GET | `/api/catalog/periods` | Períodos letivos |
| GET | `/api/catalog/people` | Busca de pessoas (somente administrador) |
| GET | `/api/catalog/statuses` | Status de reserva |
| GET | `/api/reservations/availability` | Recursos disponíveis no horário |
| POST | `/api/reservations` | Cria reserva normal ou semanal |
| GET | `/api/reservations/mine` | Reservas do usuário (`from`, `to`) |
| GET | `/api/reservations/agenda` | Agenda do dia (`date`, `categoryId`, `itemId`, `typeId`) |
| POST | `/api/reservations/{id}/cancel` | Cancela uma reserva |
| GET | `/api/reservations/pending` | Reservas aguardando o usuário como autorizador |
| POST | `/api/reservations/{id}/approve` | Autoriza uma reserva pendente |
| POST | `/api/reservations/{id}/reject` | Recusa uma reserva pendente |

## Estrutura

```text
frontend/
├── src/
│   ├── api.ts             cliente HTTP da API
│   ├── auth.tsx           contexto de autenticação/sessão
│   ├── types.ts           contratos dos DTOs
│   ├── components/        layout, alertas, modal, status
│   └── pages/             login, início, reservas, agenda, autorizações
├── vite.config.ts         proxy /api e base /app/ no build
└── .env.example
```

## Observações

- A API nunca devolve a senha (`senhaMd5`) nem serializa entidades Hibernate diretamente.
- As regras de negócio continuam nos services/EJBs existentes; a camada REST apenas orquestra as
  operações e converte os dados para DTOs.
- Não há suíte de testes automatizados no projeto. A validação atual foi feita com build do Maven,
  publicação no WildFly e chamadas reais aos endpoints.
