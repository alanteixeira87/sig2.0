# Validacao dos modulos externos

Data: 2026-06-21

## Modulo: Gerenciador de JSON, nomenclatura e regras de longa duracao

Origem: `f:\Gerenciador_2.0-main\Gerenciador_2.0-main`

Arquivos avaliados:
- `index.html`
- `script.js`
- `brand-mapping.js`
- `brand-mapping.json`
- `style.css`

Resultado tecnico:
- `brand-mapping.js` passou em `node --check`.
- `script.js` passou em `node --check`.
- Assets referenciados existem: `logo.avif`, `Imagemreferencia.png`, `Imagem referencia.png`.
- `brand-mapping.json` possui BOM no inicio. Funciona se o BOM for removido antes do parse, mas pode falhar em leitores JSON estritos.

Funcionalidades identificadas e status no projeto atual:
- Gerador de nomenclatura de logs/evidencias: integrado em `/nomenclature` e atalho na execucao.
- Gerenciador de agendamentos de testes longos: integrado em `/scheduling` com agenda persistida no banco.
- Autoagendamento apos aprovacao: integrado; testes OK aprovados de longa duracao geram `TestSchedule`.
- Regras de Pix Scheduling, Pix Verification e Pix Retry: integradas em `TestRule` e seed.
- Gerador de payload JSON FVP por marca, segmento e tipo de teste: integrado em `/json-generator`.
- Mapeamento de marcas com alias e AS-ID por PF/PJ: integrado via seed a partir de `brand-mapping.js` e bases de validacao.
- Exportacao/importacao local via `localStorage`: nao migrado; substituido por persistencia no banco e API.

Riscos para uso em producao:
- Login client-side com senha em Base64 (`qa2026`), sem seguranca real.
- Dependencia de CDN para Tailwind e Lucide.
- Dados sensiveis de CPF/CNPJ/conta podem ficar em `localStorage`.
- Muitas regras estao acopladas ao DOM; antes de integrar, devem virar servicos backend ou helpers compartilhados.
- O arquivo JSON com BOM precisa ser normalizado se for importado pelo backend.

Recomendacao de integracao:
- Migrar primeiro `brand-mapping.js` para seed/tabela de marcas.
- Migrar as regras de longa duracao para `TestRule` e servico backend.
- Criar tela interna de gerador de payload com dados vindos do banco, nao de `localStorage`.
- Trocar senha local por RBAC da plataforma.

Status: principais funcoes operacionais migradas. Pendencia apenas para exportacao/importacao local, que foi substituida por fluxo persistido no banco.

## Rodada de validacao MVP por perfil

Data: 2026-06-21

Perfis validados:
- Admin Master: `admin@demo.com`
- Gestor: `gestor@demo.com`
- Analista: `analista@demo.com`
- QA: `qa@demo.com`

Resultado dos checks automatizados:
- Build da API concluido com sucesso.
- Testes automatizados da API: 11/11 passando.
- Build da web concluido com sucesso.
- Rotas principais da web respondendo 200: `/dashboard`, `/accounts`, `/history`, `/json-generator`, `/nomenclature`, `/tests`, `/validation`, `/users`, `/scheduling` e `/execution/[id]`.
- Matriz de permissoes da API sem inconsistencias: acessos permitidos retornaram 200 e acessos proibidos retornaram 403.
- Dashboard do QA validado com fila pessoal, filtros e contas proprias.
- Historico/API de testes consultavel pelo QA.
- Fila de validacao consultavel por Admin/Gestor/Analista e bloqueada para QA.
- Contas do QA sem vazamento de contas de outros usuarios.
- Bloqueio simultaneo por marca/alias validado: QA Demo foi impedido de iniciar AILOS enquanto David esta com teste ativo no mesmo alias.

Correcoes aplicadas nesta rodada:
- A fila de testes do dashboard deixou de limitar os filtros a apenas 10 registros e agora retorna ate 100 itens para `assignedQueue` e `myAssignedQueue`.
- O inicio de teste ficou idempotente para o proprio QA: se o teste ja estiver em andamento para ele, a API retorna a execucao atual em vez de criar outra execucao vazia.

Inconsistencias/risco residual para apresentacao:
- A validacao automatica completa de ZIP/log FVP da ferramenta antiga ainda nao foi portada; hoje o MVP cobre evidencias, link, texto padrao e fluxo manual.
- A tela web foi validada por build e resposta HTTP; para uma homologacao mais forte antes de producao, ainda vale rodar um roteiro visual clicando em cada fluxo no navegador.
- O dashboard trabalha com uma janela de ate 100 testes por fila para manter a tela responsiva. Para volume real maior, o ideal e evoluir para paginacao server-side.

Status de prontidao para apresentacao: aproximadamente 90% para MVP, com os fluxos principais por papel operacionais e riscos conhecidos documentados.

## Modulo: Ferramenta de validacao FVP

Origem: `f:\Ferramento-de-valida-o-main\Ferramento-de-valida-o-main`

Arquivos avaliados:
- `index.html`
- `app.js`
- `mapping.json`
- `mapping-utf8.json`
- `style.css`

Resultado tecnico:
- `app.js` passou em `node --check`.
- Asset referenciado existe: `logo.avif`.
- `mapping.json` e `mapping-utf8.json` possuem BOM no inicio. Funcionam se o BOM for removido antes do parse, mas podem falhar em leitores JSON estritos.

Funcionalidades identificadas e status no projeto atual:
- Upload e leitura de ZIP do FVP via JSZip: pendente.
- Extracao de HTML principal do pacote: pendente.
- Extracao de AS-ID, alias, instituicao, CNPJ, BusinessEntity, BrazilCNPJ, user-agent e dados de credor: pendente.
- Resolucao de auth server por endpoints exercitados no teste: pendente.
- Validacao PF/PJ: parcialmente integrada por regras de atribuicao e segmento; validacao por log ainda pendente.
- Excecao especifica para `customer_data_unique`: pendente.
- Validacao visual de evidencias: parcialmente integrada por anexos/link e checklist de validacao; leitura automatica de ZIP ainda pendente.
- Base embarcada `dbAsId` para AS-ID -> marca/conglomerado: integrada via seed complementar.

Riscos para uso em producao:
- Login client-side com senha fixa `admin123`.
- Dependencia de CDN para JSZip e Google Fonts.
- Processamento e exibicao de HTML/logs no navegador exige sanitizacao quando for integrado.
- Uso extensivo de `innerHTML` e HTML gerado por string; precisa cuidado contra conteudo malicioso vindo de logs.
- Base de AS-ID esta hardcoded em `app.js`; deve virar tabela/seed.
- Regras estao acopladas a DOM e precisam virar servico backend.

Recomendacao de integracao:
- Criar um `LogValidationService` na API.
- Migrar `dbAsId` e `mapping-utf8.json` para seed/tabelas.
- Processar ZIP no backend e salvar resultado vinculado ao `TestExecution`.
- Exibir resultado na tela de validacao/detalhes do teste.
- Sanitizar HTML e armazenar evidencias via `StorageService`.

Status: base de AS-ID migrada; motor de validacao de ZIP/log FVP ainda precisa ser portado.

## Ordem recomendada das proximas etapas

1. Criar servico backend para validacao de ZIP/log FVP.
2. Adicionar tela interna para upload/validacao automatica de logs.
3. Vincular resultado da validacao automatica ao `TestExecution` e a fila de validacao.
4. Portar excecoes finas do validador antigo, incluindo `customer_data_unique`.
5. Revisar necessidade de exportacao de agenda/relatorios, agora que os dados ficam no banco.
