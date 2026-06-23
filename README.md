# Plataforma de Gestão, Execução e Validação de Testes Open Finance

MVP full stack em monorepo para controlar testes Open Finance/FVP, distribuir testes para QAs, validar compatibilidade de contas, gerar JSON auxiliar, organizar evidências, aplicar bloqueios de saldo e registrar auditoria.

Não há módulo Jira, cards Jira ou integração Jira neste MVP.

## Arquitetura

- `apps/api`: API NestJS, REST, JWT, guards por perfil, services para regras de negócio e storage local.
- `apps/web`: Next.js + React + TypeScript + Tailwind, com sidebar, dashboards, cadastros, execução QA e fila de validação.
- `packages/database`: Prisma schema, migration inicial e seed.
- `packages/shared`: enums, tipos e helpers compartilhados, incluindo JSON FVP, texto padrão e nomenclatura de evidência.

As regras críticas ficam centralizadas em `apps/api/src/domain/rules.ts` e services como `TestsService`, `ExecutionService` e `ValidationService`.

## Requisitos

- Node.js 22+
- Docker Desktop
- npm

No PowerShell do Windows, se `npm` for bloqueado por Execution Policy, use `npm.cmd`.

## Rodando com Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

O container da API executa `prisma migrate deploy` e seed antes de iniciar.

- Web: http://localhost:3000
- API: http://localhost:3001
- PostgreSQL: localhost:5432

## Rodando localmente sem container de app

```bash
cp .env.example .env
npm.cmd install
docker compose up -d postgres
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev -w @oftp/api
npm.cmd run dev -w @oftp/web
```

## Usuários seed

- `admin@demo.com` / `Admin@123` / `ADMIN_MASTER`
- `gestor@demo.com` / `Gestor@123` / `GESTOR`
- `analista@demo.com` / `Analista@123` / `ANALISTA`
- `qa@demo.com` / `Qa@123` / `QA`

## Implementado

- Login JWT com bcrypt e bloqueio de usuário inativo.
- RBAC para `ADMIN_MASTER`, `GESTOR`, `ANALISTA` e `QA`.
- Gestão de usuários, marcas, contas QA, planos, módulos e regras.
- Cadastro manual de testes e importação CSV com prévia de linhas válidas/inválidas.
- Atribuição com validação de QA ativo, marca ativa, conta ativa, segmento PF/PJ/BOTH, capacidades, plano, módulo, SLA e bloqueio de saldo.
- Dashboard operacional com métricas por status, resultado, SLA e bloqueios.
- Dashboard/lista QA com execução de testes atribuídos.
- Tela de execução com JSON FVP sem dados sensíveis, nomenclatura de evidência, análise padrão editável, upload local e envio para validação.
- Fila de validação com aprovação, reprovação e solicitação de ajuste.
- `BalanceLock` para regras de saldo conflitante.
- `AuditLog` para ações principais.
- Testes unitários das regras críticas.

## CSV esperado

Cabeçalho:

```csv
testId,brandName,segment,slaDueAt,testPlanName,testModuleName,testType,assignedQaEmail,ruleName,notes
```

Exemplo:

```csv
TESTE456,Banco Exemplo PF,PF,2026-06-25T18:00:00.000Z,Pix Scheduling,Pix Scheduling 1,COMUM,qa@demo.com,Pix Scheduling,Teste importado
```

## Testes e builds

```bash
npm.cmd run test -w @oftp/api
npm.cmd run build -w @oftp/api
npm.cmd run build -w @oftp/web
```

Validação realizada nesta entrega:

- API build: passou.
- Web build: passou.
- Unit tests: 8 testes passaram.

## Segurança

- Senhas são armazenadas com bcrypt.
- Autenticação via JWT.
- Guards de autenticação e perfil.
- Validação de DTOs habilitada globalmente no NestJS.
- Upload local limitado por tipo e tamanho.
- JSON FVP não inclui senhas, tokens, documentos, chaves Pix, credenciais ou dados bancários reais.

## Limitações do MVP

- Storage é local via `StorageService`; S3, Google Drive, SharePoint e similares ficam para evolução.
- CSV usa parser simples por vírgula. TODO técnico: substituir por parser robusto para aspas, delimitadores customizados e arquivos grandes.
- Dashboards usam métricas operacionais básicas.
- Redirecionamento automático de testes é apenas sugerido pela regra de bloqueio; o MVP impede atribuição inválida.
- Validação automática de logs ainda não existe.
- `npm audit` ainda reporta vulnerabilidades transitivas do ecossistema. TODO técnico: revisar upgrades compatíveis, principalmente após estabilizar versões de Next/Nest/Prisma.

## Próximas fases sugeridas

1. Parser CSV robusto com upload de arquivo e staging persistente de importação.
2. Storage externo configurável por ambiente.
3. Relatórios avançados por SLA, marca, QA, módulo e tipo de falha.
4. Validação automática de evidências/logs com regras versionadas.
5. Histórico detalhado por transição de status.
6. Filtros salvos por usuário e exportação operacional.
7. Testes e2e para login, atribuição, execução e validação.
