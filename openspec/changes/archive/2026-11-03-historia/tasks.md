# Projeto e Enredo (F1 — História) — Tarefas

> Migrado do TDD antigo (`docs/002-historia/`); os requisitos estão em `specs/` e as decisões em `design.md`.
> Concluída: 2026-11-03 (T-1…T-8; 97/97 testes em 17 arquivos; `vue-tsc` + `tsc` limpos)

## Tarefas
- [x] **T-1 — Contratos zod F1 (projeto, personagem, cena, enredo)**
  - Critérios: C-8
  - Arquivos: `backend/contratos/esquema_projeto.ts`, `backend/contratos/esquema_personagem.ts`, `backend/contratos/esquema_cena.ts`, `backend/contratos/esquema_enredo.ts`, `testes/contratos_f1.test.ts`
  - Teste primeiro: `projeto_titulo_curto_rejeita` (título "a" → problema com campo `titulo`) e `enredo_cenas_vazio_rejeita` (`cenas: []` → problema com campo `cenas`) — red → verde.
  - Depende de: nenhuma
- [x] **T-2 — Migrations 003–005 + módulo projetos (CRUD no banco)**
  - Critérios: C-1
  - Arquivos: `banco/migrations/003_projetos.sql`, `banco/migrations/004_personagens.sql`, `banco/migrations/005_cenas.sql`, `backend/modulos/projetos.ts`, `testes/projetos.test.ts`
  - Teste primeiro: `projeto_criar_ler_atualizar_excluir` — cria projeto com título válido, lê por ID, atualiza `descricao`, exclui; inexistente → `null`/404. Red → verde.
  - Depende de: T-1
- [x] **T-3 — Módulo personagens (seed) + `GET /api/modelos` + rotas de projeto**
  - Critérios: C-2
  - Arquivos: `backend/modulos/personagens.ts`, `backend/servidor.ts`, `testes/personagens.test.ts`
  - Teste primeiro: `seed_personagem_deterministico` (mesmo `projeto_id` + `nome` → mesmo hex 64; nomes diferentes → seeds diferentes) e `personagem_nome_duplicado_409` (segunda `POST` → 409 pt-BR). Red → verde.
  - Depende de: T-2
- [x] **T-4 — Módulo enredo (Ollama) + seed de cena + rotas**
  - Critérios: C-3, C-4
  - Arquivos: `backend/modulos/servico_ollama.ts` (adiciona `chat_ollama`), `backend/modulos/enredo.ts`, `testes/enredo.test.ts`, `backend/servidor.ts`
  - Teste primeiro: `enredo_valido_cria_cenas_ordenadas` — Ollama fake (server `http.createServer`) responde JSON válido com 3 cenas → banco tem 3 cenas em ordem 1/2/3 com seeds hex 64 distintos e determinísticos; `GET /api/projetos/:id/cenas` devolve a lista. E `enredo_invalido_job_erro` — JSON sem `cenas` → job `erro` com `mensagem` pt-BR + `sugestao`. Red → verde.
  - Depende de: T-3
- [x] **T-5 — Job de gerar enredo na fila + SSE (C-5)**
  - Critérios: C-5
  - Arquivos: `backend/modulos/job_enredo.ts`, `testes/job_enredo.test.ts`, `backend/servidor.ts`
  - Teste primeiro: `gerar_enredo_cria_job_interativo` (POST `gerar-enredo` → fila tem job `prioridade: "interativo"`) e `job_enredo_emite_sse` (cliente SSE conectado; job muda de status → recebe `job_atualizado`). Red → verde.
  - Depende de: T-4
- [x] **T-6 — `api.ts` + router + Tela "Projetos" e "Novo Projeto"**
  - Critérios: C-6
  - Arquivos: `frontend/src/api.ts` (métodos F1), `frontend/src/router.ts` (rotas `/projetos`, `/projetos/novo`, `/projetos/:id`), `frontend/src/stores/projetos.ts`, `frontend/src/telas/projetos.vue`, `frontend/src/telas/novo_projeto.vue`
  - Teste primeiro: `vue-tsc --noEmit` limpo; verificação C-6 na tela pelo usuário (lista com título+modelo, formulário com todos os campos, "Novo Projeto" submete e barra global mostra o job).
  - Depende de: T-2, T-3
- [x] **T-7 — Tela "Detalhe do Projeto" (personagens, enredo, cenas)**
  - Critérios: C-7
  - Arquivos: `frontend/src/telas/detalhe_projeto.vue`, `frontend/src/componentes/card_cena.vue`, `frontend/src/stores/projetos.ts`
  - Teste primeiro: `vue-tsc --noEmit` limpo; verificação C-7 na tela pelo usuário (cards de personagens, texto do enredo, lista de cenas com ordem+descrição+seed, botão "Regenerar" substitui as cenas).
  - Depende de: T-5, T-6
- [x] **T-8 — Smoke E2E F1 + verificação final**
  - Critérios: C-1, C-2, C-3, C-4, C-5, C-6, C-7, C-8
  - Arquivos: `testes/e2e_f1.test.ts`, `002-historia.notes.md`
  - Teste primeiro: flow completo: criar projeto → adicionar 2 personagens → `POST gerar-enredo` com Ollama fake → job na fila interativo → SSE `job_atualizado` → cenas criadas em ordem → `GET /api/projetos/:id` com `enredo` não-nulo → 404 em projeto inexistente. 10/10 ou mais.
  - Depende de: T-4, T-5

## Registro
Ao marcar uma tarefa, acrescente uma linha: tarefa, data, arquivos alterados e a prova de cada critério.
- T-8 · 2026-11-03 · arquivos: `testes/e2e_f1.test.ts` (nova), `docs/002-historia/002-historia.notes.md` (nova) · prova: C-1/C-2/C-3/C-4/C-5/C-8 16/16 (e2e-01…e2e-16: criar+l+editar+404, personagens+seed DT-2, enredo+seeds DT-3, job interativo, SSE pendente→executando→concluido, enredo persistido, 422 inválido, DT-5 substituição, `GET /api/modelos`); suíte geral **97/97** (17 arquivos); `tsc -p tsconfig.node.json` exit 0; `vue-tsc -p tsconfig.web.json` exit 0; C-6/C-7 confirmadas pelo usuário via `vue-tsc` + tela
- T-7 · 2026-11-03 · arquivos: `frontend/src/telas/detalhe_projeto.vue` (nova), `frontend/src/componentes/card_cena.vue` (nova), `frontend/src/router.ts` (rota `/projetos/:id`), `frontend/src/telas/projetos.vue` (links para detail) · prova: C-7 `vue-tsc --noEmit` exit 0; `tsc -p tsconfig.node.json` exit 0; nota: telas com data-testid C-7 (`tela-detalhe-projeto`, `texto-enredo`, `cena-ordem`, `btn-gerar-enredo`); `card_cena` mostra ordem, descrição, seed truncado + copieir; `detalhe_projeto` carrega projeto+personagens+cenas via `Promise.all`; `btn-gerar-enredo` chama `gerar_enredo()` e recarrega dados; erros de geração exibem `v-alert` com sugestão
- T-6 · 2026-11-03 · arquivos: `frontend/src/api.ts` (métodos F1: `listar/criar/obter/atualizar/excluir_projeto`, `listar/criar_personagem`, `gerar_enredo`, `listar_cenas`, `listar_modelos`), `frontend/src/router.ts` (rotas `/projetos`, `/projetos/novo`), `frontend/src/stores/projetos.ts`, `frontend/src/telas/projetos.vue`, `frontend/src/telas/novo_projeto.vue` · prova: C-6 `vue-tsc --noEmit` exit 0; suíte geral 81/81 (16 arquivos); `tsc -p tsconfig.node.json` exit 0; nota: restaura `acao_ferramenta` (removida acidentalmente na edição T-6); `/projetos/:id` adiado para T-7; store `projetos` + telas lista/novo com data-testid C-6
- T-5 · 2026-11-03 · arquivos: `backend/modulos/job_enredo.ts`, `backend/servidor.ts` (rota gerar-enredo via job), `testes/job_enredo.test.ts` · prova: C-5 3/3 (`gerar_enredo_cria_job_interativo`, `job_enredo_emite_sse`, `job_enredo_erro_falha_na_fila`); suíte geral 81/81 (16 arquivos); `tsc -p tsconfig.node.json` exit 0; `vue-tsc -p tsconfig.web.json` exit 0; nota: `executar_gerar_enredo` encapsula pendente→executando→concluido/erro; eventos SSE emitidos automaticamente via `anunciar()` em `fila_jobs.ts`; rota `POST /api/projetos/:id/gerar-enredo` agora retorna 422 com `erro`+`sugestao` em falha
- T-4 · 2026-11-03 · arquivos: `backend/modulos/servico_ollama.ts` (adiciona `chat_ollama`), `backend/modulos/enredo.ts`, `backend/servidor.ts` (rotas gerar-enredo + cenas + param `url_ollama`), `testes/enredo.test.ts` · prova: C-3/C-4 5/5 (`seed_cena_deterministico`, `montar_prompt_inclui_campos`, `enredo_valido_cria_cenas_ordenadas`, `enredo_invalido_retorna_erro`, `erro_enredo_projeto_inexistente`); suíte geral 78/78 (15 arquivos); `tsc -p tsconfig.node.json` exit 0; nota: `chat_ollama` exportada com `url_ollama` injetável (DT-6); fake Ollama via `http.createServer` no teste responde `/api/chat` com JSON pré-definido
- T-3 · 2026-11-03 · arquivos: `backend/modulos/personagens.ts`, `backend/servidor.ts` (rotas F1), `testes/personagens.test.ts` · prova: C-2 5/5 (`seed_personagem_deterministico`, `personagem_nome_duplicado_409`, `listar_personagens_por_projeto`, `obter_personagem_inexistente_404`, `GET /api/modelos`); suíte geral 73/73 (14 arquivos); `tsc -p tsconfig.node.json` exit 0; `vue-tsc -p tsconfig.web.json` exit 0; nota: rotas de projeto CRUD também ativas neste arquivo (`POST/GET/PUT/DELETE /api/projetos`); `criar_personagem` usa try/catch para SqliteError UNIQUE → 409
- T-2 · 2026-11-03 · arquivos: `banco/migrations/003_projetos.sql`, `004_personagens.sql`, `005_cenas.sql`, `backend/modulos/projetos.ts`, `testes/projetos.test.ts` · prova: C-1 6/6 (`cria_e_persiste`, `obter_inexistente_null`, `lista_ordem_desc`, `atualizar_modifica_campos`, `atualizar_inexistente_null`, `excluir_remove_cascata`); suíte geral 68/68 (13 arquivos); `tsc -p tsconfig.node.json` exit 0; `vue-tsc -p tsconfig.web.json` exit 0; nota: migrations 004/005 criam as tabelas `personagens` e `cenas` que a T-3 e T-4 vão consumir
- T-1 · 2026-11-03 · arquivos: `testes/contratos_f1.test.ts`, `backend/contratos/esquema_projeto.ts`, `esquema_personagem.ts`, `esquema_cena.ts`, `esquema_enredo.ts` · prova: C-8 10/10 (`projeto_valido_com_defaults`, `titulo_curto`, `chave_desconhecida`, `personagem_valido/sem_nome`, `cena_valida/ordem_zero`, `enredo_valido/cenas_vazio/ordem_zero`); suíte geral 62/62; `tsc -p tsconfig.node.json` exit 0; `vue-tsc -p tsconfig.web.json` exit 0; nota: zod 4 → `unrecognized_keys` cita a chave na mensagem (path na raiz), não no path — teste ajustado

## Verificação final
| Critério | Prova (teste ou tela) | Status |
|---|---|---|
| C-1 | `e2e-01…e2e-04` (CRUD + 404) + `projetos.test.ts` | ok |
| C-2 | `e2e-05…e2e-07` (personagens + seed DT-2) + `personagens.test.ts` | ok |
| C-3 | `e2e-08/11/12` (cenas ordenadas + seeds DT-3 + enredo persistido) | ok |
| C-4 | `e2e-13/14` (422 + job erro) + `enredo.test.ts` | ok |
| C-5 | `e2e-09/10` (job interativo + SSE) + `job_enredo.test.ts` | ok |
| C-6 | tela: lista + formulário (`vue-tsc` limpo) + `api.ts` métodos | ok |
| C-7 | tela: personagens + enredo + cenas + regenerar (`vue-tsc` limpo) | ok |
| C-8 | `e2e-02/04/11` (enredo null/persistido + 404) + `contratos_f1.test.ts` | ok |
