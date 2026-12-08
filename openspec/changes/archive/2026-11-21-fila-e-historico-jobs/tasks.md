# Tasks

> Uma tarefa por vez, teste primeiro. Os testes usam banco temporário e manipuladores falsos, nunca o workspace real. "Modelo" é o subagente sugerido.

## 1. Backend

- [x] 1.1 Retomar aceita job com erro
  - Modelo: haiku
  - Cobre: fila-jobs, Retomada de job interrompido (cenários "Tentar de novo um job com erro" e "Retomar job concluído")
  - Ler antes: design D2, `backend/modulos/fila_jobs.ts:246-257`, `testes/executor_jobs.test.ts`, `testes/rotas_jobs.test.ts`
  - Arquivos: `backend/modulos/fila_jobs.ts`, `backend/rotas/jobs.ts`, `testes/executor_jobs.test.ts`, `testes/rotas_jobs.test.ts`
  - Teste primeiro: um job `erro` retomado reexecuta com os mesmos parâmetros e termina `concluido`, sem mensagem nem sugestão; retomar um `concluido` dá 409 em pt-BR.
  - Feito quando: os dois arquivos de teste ficam verdes, e a mensagem do 409 diz "interrompidos ou com erro"

- [x] 1.2 Descartar e limpar jobs
  - Modelo: sonnet
  - Cobre: fila-jobs, Descartar e limpar jobs
  - Ler antes: design D3 e D6, `backend/modulos/fila_jobs.ts:41-43` (anunciar), `backend/rotas/jobs.ts`
  - Arquivos: `backend/modulos/fila_jobs.ts`, `backend/rotas/jobs.ts`, `testes/rotas_jobs.test.ts`
  - Teste primeiro: os dois cenários da spec, um `status` inválido (400), um id inexistente (404) e a emissão de `jobs_removidos { ids }` no barramento.
  - Feito quando: `testes/rotas_jobs.test.ts` verde

- [x] 1.3 Histórico paginado
  - Modelo: haiku
  - Cobre: fila-jobs, Histórico paginado
  - Ler antes: design D5, `backend/modulos/fila_jobs.ts:105-110` (listar_jobs), `backend/rotas/jobs.ts`
  - Arquivos: `backend/modulos/fila_jobs.ts`, `backend/rotas/jobs.ts`, `testes/rotas_jobs_historico.test.ts` (novo)
  - Teste primeiro: os dois cenários da spec e os 400 (`pagina=0`, `pagina=abc`, `status=xyz`).
  - Feito quando: `rotas_jobs_historico.test.ts` verde

- [x] 1.4 Migration do término do job
  - Modelo: sonnet
  - Cobre: fila-jobs, Momento de término do job
  - Ler antes: design D7, `banco/migrations/018_cena_presentes_variacao.sql`, `testes/migration_016.test.ts` (modelo de teste de migration), `backend/modulos/fila_jobs.ts:115-260` (transições), `backend/modulos/executor_jobs.ts` (onde chama as transições com o relógio)
  - Arquivos: `banco/migrations/019_jobs_finalizado_em.sql` (novo), `backend/modulos/fila_jobs.ts`, `backend/modulos/executor_jobs.ts`, `testes/migration_019.test.ts` (novo), `testes/executor_jobs.test.ts`
  - Teste primeiro: os dois cenários da spec; o campo aparece em `GET /api/jobs`.
  - Feito quando: os dois arquivos de teste verdes, e a suíte da fila (`executor_jobs`, `rotas_jobs`) também

- [x] 1.5 Limpeza do histórico por idade
  - Modelo: sonnet
  - Cobre: fila-jobs, Limpeza do histórico por idade
  - Ler antes: design D8, `backend/modulos/fila_jobs.ts:230-235` (boot), `backend/servidor.ts:190-200` (relógio) e `:590-596` (parar)
  - Arquivos: `backend/modulos/fila_jobs.ts`, `backend/servidor.ts`, `testes/limpeza_jobs.test.ts` (novo)
  - Teste primeiro: os dois cenários da spec com relógio falso, o anúncio de `jobs_removidos` com os ids, e a limpeza rodando no boot do servidor.
  - Feito quando: `limpeza_jobs.test.ts` e `testes/rotas_jobs.test.ts` verdes

## 2. Frontend

- [x] 2.1 Store e API: remoções, retomar e descartar
  - Modelo: haiku
  - Cobre: fila-jobs, Descartar e limpar jobs (lado do cliente), design D3
  - Ler antes: `frontend/src/stores/fila.ts:100-190`, `frontend/src/api.ts` (cancelar_job), `testes/ui/store_fila.test.ts`
  - Arquivos: `frontend/src/api.ts`, `frontend/src/stores/fila.ts`, `testes/ui/store_fila.test.ts`
  - Teste primeiro: o evento `jobs_removidos` tira os ids da lista; as ações `descartar(id)` e `limpar_concluidos()` chamam as rotas novas; o getter `com_erro` conta os jobs em `erro`; `historico_jobs(pagina, status)` na API monta a query certa.
  - Feito quando: `store_fila.test.ts` verde

- [x] 2.2 Contador, alerta de erro e "Ver jobs" no dock
  - Modelo: sonnet
  - Cobre: fila-jobs, Dock de jobs e gaveta da fila ("Contador só com a fila real"), Alerta de jobs com erro ("Alerta com contagem")
  - Ler antes: design D1 e D4, `frontend/src/componentes/dock_jobs.vue`, `frontend/src/componentes/gaveta_fila.vue`, `testes/ui/dock_jobs.test.ts`, `testes/ui/gaveta_fila.test.ts`
  - Arquivos: `frontend/src/componentes/dock_jobs.vue`, `frontend/src/componentes/gaveta_fila.vue`, `testes/ui/dock_jobs.test.ts`, `testes/ui/gaveta_fila.test.ts`
  - Teste primeiro: "Fila (3)" com a mistura do cenário; alerta "2 com erro" que vira "1 com erro"; botão "Retomar" também nos jobs com erro da gaveta; link "Ver todos" e ação "Ver jobs" do toast levando a `/jobs` (o alerta leva a `/jobs?status=erro`).
  - Feito quando: os dois testes de UI verdes

- [x] 2.3 Tela Jobs, rota e item no menu
  - Modelo: sonnet
  - Cobre: fila-jobs, Tela Jobs ("Lista e filtro", "Troca de página", "Ações por estado")
  - Ler antes: design D5 e D6, `frontend/src/router.ts:30-35`, `frontend/src/componentes/rail_app.vue:30-45`, `frontend/src/rotulos.ts` (rotulo_job)
  - Arquivos: `frontend/src/telas/jobs.vue` (novo), `frontend/src/router.ts`, `frontend/src/componentes/rail_app.vue`, `testes/ui/tela_jobs.test.ts` (novo)
  - Teste primeiro: os três cenários automatizados da spec (com a API mockada), o filtro inicial lido de `?status=erro`, a recarga da página após `jobs_removidos`, o término com a duração ("terminou 14:32 · 2 min 5 s") e "—" no projeto que não existe mais.
  - Feito quando: `tela_jobs.test.ts` verde

- [x] 2.4 Seleção e ações em lote na tela Jobs
  - Modelo: sonnet
  - Cobre: fila-jobs, Seleção e ações em lote (os três cenários automatizados)
  - Ler antes: design D9, `frontend/src/telas/jobs.vue`, `testes/ui/tela_jobs.test.ts`
  - Arquivos: `frontend/src/telas/jobs.vue`, `testes/ui/tela_jobs.test.ts`
  - Teste primeiro: os três cenários da spec, mais o caso de uma chamada falhando no meio do lote.
  - Feito quando: `tela_jobs.test.ts` verde e o cenário "Ações em lote na tela" conferido no app
  - Resultado: 13 testes da tela verdes. No app, "selecionar todos" marcou os 18 com erro, a barra mostrou "Tentar de novo (18)" e "Descartar (18)", e "Limpar seleção" desmarcou tudo. O descarte real não foi executado, para preservar o histórico do usuário.

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: todos os cenários; os de verificação na tela ("Gaveta com retomar e cancelar", "Alerta leva à tela", "Limpar concluídos na tela")
  - Passos: `npx vitest run` e `npm run typecheck` verdes; reiniciar o `npm run dev` e conferir no Chrome o contador real, o alerta com um job de erro, as ações da tela Jobs e a limpeza dos concluídos.
  - Feito quando: suíte e typecheck verdes e os três cenários de tela conferidos

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
