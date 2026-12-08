# Tasks

> Uma tarefa por vez, teste primeiro. Os testes usam banco temporário e Ollama fake; nunca o workspace real. "Modelo" é o subagente sugerido. `backend/servidor.ts`, `backend/modulos/enredo.ts`, `backend/modulos/job_enredo.ts` e `frontend/src/api.ts` usam CRLF: preserve.

## 1. Backend

- [x] 1.1 Migration 022 e aprovação zerada a cada plano novo
  - Modelo: haiku
  - Cobre: episodios, Aprovação do plano ("Plano novo pede aprovação de novo", "Projetos antigos"); design D1
  - Ler antes: `banco/migrations/021_episodio_frases_faltando.sql`, `testes/migration_020.test.ts`, `gerar_plano` em `backend/modulos/enredo.ts` (a transação de gravação)
  - Arquivos: `banco/migrations/022_plano_aprovado.sql` (novo), `testes/migration_022.test.ts` (novo), `backend/modulos/enredo.ts`, `testes/enredo_documento.test.ts`
  - Teste primeiro: a migration preenche só os projetos com cenas; `gerar_plano` deixa `plano_aprovado_em` nulo.
  - Feito quando: os testes novos e os de enredo verdes

- [x] 1.2 Um episódio por vez: sem cadeia entre episódios
  - Modelo: sonnet
  - Cobre: episodios, Cenas geradas por bloco em cadeia (os dois cenários); enredo-cenas, Geração do enredo enfileirada ("Enfileirar o enredo"); design D2
  - Ler antes: `backend/modulos/job_enredo.ts`, `gerar_cenas_bloco` em `backend/modulos/enredo.ts` (o cálculo de `proximo`), `testes/enredo_cadeia.test.ts`, `testes/job_enredo.test.ts`, `testes/rotas_enredo_job.test.ts`
  - Arquivos: `backend/modulos/job_enredo.ts`, `backend/modulos/enredo.ts`, `testes/enredo_cadeia.test.ts`, `testes/job_enredo.test.ts`, `testes/rotas_enredo_job.test.ts`
  - Teste primeiro: o job de enredo não enfileira episódio; o último bloco do episódio devolve `proximo` nulo; os testes de cadeia passam a gerar episódio por episódio.
  - Feito quando: os três testes e a suíte de enredo verdes

- [x] 1.3 Aprovar, gerar um episódio e listagem com o plano
  - Modelo: sonnet
  - Cobre: episodios, Aprovação do plano ("Aprovar gera só o episódio 1" e aprovar duas vezes), Gerar de novo a partir de um episódio (os três cenários automatizados), Listagem de episódios ("Plano e momentos na listagem"); design D3 e D8
  - Ler antes: `backend/rotas/episodios.ts`, `enfileirar_episodio` em `backend/modulos/job_enredo.ts`, `testes/rotas_episodios.test.ts`
  - Arquivos: `backend/rotas/episodios.ts`, `testes/rotas_episodios.test.ts`, `testes/rotas_plano_aprovar.test.ts` (novo)
  - Teste primeiro: os cenários da spec, incluindo 422 sem plano, 409 com job de enredo ativo, 409 fora da ordem e 409 sem aprovação.
  - Feito quando: os dois testes verdes

- [x] 1.4 Edição do plano
  - Modelo: sonnet
  - Cobre: episodios, Edição do plano (os três cenários); design D4
  - Ler antes: `backend/rotas/episodios.ts`, a gravação dos episódios em `gerar_plano` (`backend/modulos/enredo.ts`), `backend/contratos/esquema_enredo.ts` (esquema dos momentos)
  - Arquivos: `backend/rotas/episodios.ts`, `backend/contratos/esquema_plano_edicao.ts` (novo), `testes/rotas_plano_editar.test.ts` (novo)
  - Teste primeiro: os três cenários, 400 em título vazio ou momentos fora de 1 a 8, e cenas intactas depois de salvar.
  - Feito quando: o teste novo verde

- [x] 1.5 Instrução de ajuste no plano
  - Modelo: haiku
  - Cobre: enredo-cenas, Geração do enredo enfileirada ("Ajuste pedido pelo usuário"); design D5
  - Ler antes: a rota `gerar-enredo` em `backend/servidor.ts:478-492`, `enfileirar_enredo` e o manipulador em `backend/modulos/job_enredo.ts`, `montar_prompt_plano` e `montar_prompt_lote_documento` em `backend/modulos/enredo.ts`
  - Arquivos: `backend/servidor.ts`, `backend/modulos/job_enredo.ts`, `backend/modulos/enredo.ts`, `testes/rotas_enredo_job.test.ts`
  - Teste primeiro: a instrução chega aos dois prompts de plano; mais de 1.000 caracteres dá 400; sem instrução o prompt fica igual ao de hoje.
  - Feito quando: o teste verde

- [x] 1.6 Pipeline esperando a aprovação
  - Modelo: haiku
  - Cobre: enredo-cenas, Geração do enredo enfileirada ("Pipeline acompanha o enredo"); design D6
  - Ler antes: `backend/modulos/servico_estado_projeto.ts:98-125`, `testes/servico_estado_projeto.test.ts`
  - Arquivos: `backend/modulos/servico_estado_projeto.ts`, `testes/servico_estado_projeto.test.ts`
  - Teste primeiro: plano sem aprovação → `pendente` com o motivo; aprovado sem cenas → `pendente` com o motivo de hoje; job ativo e erro como hoje.
  - Feito quando: o teste verde

## 2. Frontend

- [x] 2.1 API do cliente para o plano
  - Modelo: haiku
  - Cobre: design D4, D5 e D8 (cliente)
  - Ler antes: `frontend/src/api.ts` (`gerar_enredo`, `listar_episodios`, `regerar_a_partir_do_episodio`, `EpisodioApi`), `testes/ui/api_documento.test.ts`
  - Arquivos: `frontend/src/api.ts`, `testes/ui/api_plano.test.ts` (novo)
  - Teste primeiro: `aprovar_plano(id)`, `salvar_plano(id, plano)`, `gerar_enredo(id, instrucao?)` com o corpo certo, `gerar_episodio(id, n)` (renomeia `regerar_a_partir_do_episodio`, ajustando quem chama) e `listar_episodios` com `plano_aprovado` e `momentos`.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 2.2 Componente de revisão do plano
  - Modelo: sonnet
  - Cobre: telas-projeto, Revisão do plano no Roteiro ("Editar e salvar", "Acrescentar e remover"); design D7
  - Ler antes: `frontend/src/telas/projeto/etapa_roteiro.vue`, `frontend/src/componentes/projeto/passo_ideia.vue` (padrão de formulário)
  - Arquivos: `frontend/src/componentes/projeto/plano_roteiro.vue` (novo), `testes/ui/plano_roteiro.test.ts` (novo)
  - Teste primeiro: os dois cenários automatizados, o indicador de edições não salvas e a ausência de acrescentar/remover com documento ou depois da aprovação.
  - Feito quando: o teste verde

- [x] 2.3 Etapa Roteiro: aprovar, pedir ajuste e botões por episódio
  - Modelo: sonnet
  - Cobre: telas-projeto, Revisão do plano no Roteiro (aviso antes da aprovação e ao sair) e Aprovar e pedir ajuste no Roteiro (os três cenários); design D7
  - Ler antes: `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/etapa_roteiro.test.ts`, `testes/ui/etapa_roteiro_episodios.test.ts`
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/etapa_roteiro.test.ts`, `testes/ui/etapa_roteiro_episodios.test.ts`
  - Teste primeiro: os cenários automatizados com a API mockada, e os testes atuais ajustados ao botão novo.
  - Feito quando: os testes de UI verdes

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela ("Retomar depois", "Botão no roteiro")
  - Passos: `npx vitest run` e `npm run typecheck` verdes; reiniciar o `npm run dev`; no Chrome, gerar o plano de um projeto, editar e salvar, recarregar a página, pedir um ajuste, aprovar, ver só o episódio 1 ser gerado e gerar o episódio 2 pelo botão.
  - Feito quando: suíte e typecheck verdes e os dois cenários de tela conferidos

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
