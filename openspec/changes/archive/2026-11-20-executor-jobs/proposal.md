# Proposal

## Why

A fila existe só no papel: `agendar` (`agendador_gpu.ts:31`) e `prontos_para_agendar`
(`fila_jobs.ts:125`) aparecem apenas nos testes, e render, voz e export rodam dentro do request
(`servidor.ts:486-506`, `:603-616`), segurando a conexão, disputando a GPU e sem cancelamento.
`retomar` deixa job zumbi e `POST /api/jobs/:id/iniciar|concluir` deixam o cliente forjar estado
(diagnóstico §4, itens 1, 2 e 10). Esta é a change 3 do roadmap (`docs/003-reanalise/roadmap.md`)
e pressupõe as changes 1 (`estabilizar-base`) e 2 (`estudio-shell-ui`) aplicadas.

## What Changes

- `criar_servidor` recebe um objeto `DepsServidor`; os 7 parâmetros posicionais continuam
  aceitos por um adaptador, para os testes atuais não quebrarem.
- `BarramentoEventos` injetável (`emitir`/`assinar`) substitui o singleton de `rotas/evento.ts`;
  `fila_jobs` deixa de importar de `rotas/`. O SSE ganha heartbeat `: ping` a cada 15 s.
- Migration `009`: colunas `progresso`, `etapa`, `projeto_id`, `cancelado_em` (roadmap §3) e
  `parametros` em `jobs`; todo job grava `referencia` no formato do roadmap §6.
- `executar_como_job`: um único ciclo de vida (pendente → executando → concluído, erro ou
  interrompido) com `AbortSignal` e `reportar(progresso, etapa)`. Os 5 `job_*.ts` migram para ele.
- `ExecutorJobs`: um worker por GPU sobre a fila persistida, com prioridade interativo × batch,
  cancelamento e retomar que reenfileira de verdade. No boot, `executando` vira `interrompido`.
- **BREAKING (API):** `POST /api/render/:id`, `POST /api/render/:id/cena/:ordem`,
  `POST /api/voz/:id`, `POST /api/voz/:id/cena/:ordem` e `POST /api/exportar/:id` respondem
  `202 { jobs: [{ id, referencia }] }` e só enfileiram. Nova `POST /api/jobs/:id/cancelar`.
  Saem `POST /api/jobs/:id/iniciar` e `POST /api/jobs/:id/concluir`.
- Progresso real: ComfyUI por polling de `/history` com progresso estimado; Kokoro por etapa;
  ffmpeg por cena.
- Frontend: `stores/fila.ts` é a única conexão SSE e expõe o estado da conexão;
  `stores/projeto_atual.ts` deriva o estado por cena por `referencia` (some a contagem global
  da Render e o polling de 5 s); componente base `progresso_job.vue`; dock com progresso real
  e gaveta da fila (retomar/cancelar); etapas Render e Voz com progresso por cena.

## Capabilities

### New Capabilities
Nenhuma.

### Modified Capabilities
- `fila-jobs`: executor real por GPU, ciclo de vida único com progresso, cancelamento,
  retomada que reexecuta, referência padronizada, heartbeat, dock e gaveta da fila.
- `servidor-api`: composição por `DepsServidor` e barramento de eventos injetável.
- `cliente-api`: funções de render, voz e export devolvem os jobs enfileirados; `cancelar_job`.
- `voz-tts`: síntese de todas as vozes responde 202 com os jobs.
- `render-comfyui`: progresso de render com porcentagem e etapa por cena.
- `export-video`: progresso da exportação com porcentagem por cena.
- `telas-projeto`: etapas Render e Voz mostram progresso por cena e permitem cancelar.

## Impact

- Backend: `servidor.ts`, `rotas/evento.ts`, `rotas/jobs.ts` (novo), `rotas/render.ts`,
  `rotas/voz.ts`, `rotas/exportar.ts` (novos), `modulos/barramento_eventos.ts`,
  `modulos/ciclo_job.ts`, `modulos/executor_jobs.ts` (novos), `fila_jobs.ts`,
  `agendador_gpu.ts`, os 5 `job_*.ts`, `servico_comfyui.ts`, `servico_tts.ts`,
  `banco/migrations/009_jobs_execucao.sql` (novo).
- Contrato: `compartilhado/contratos/job.ts` (Job com os campos novos, `JobsEnfileirados`).
- Frontend: `api.ts`, `stores/fila.ts`, `stores/projeto_atual.ts`,
  `componentes/base/progresso_job.vue` (novo), `componentes/dock_jobs.vue`,
  `telas/projeto/etapa_render.vue`, `telas/projeto/etapa_voz.vue`, `telas/sistema.vue`.
- Testes que mudam por causa da resposta 202 ou das rotas removidas: `servidor_f2.test.ts`,
  `rotas_voz.test.ts`, `cliente_api.test.ts`, `evento_sse.test.ts`, `e2e_smoke.test.ts`,
  `agendador.test.ts`; os 5 `job_*.test.ts` e os que importam `assinar` de `rotas/evento`
  (`job_enredo.test.ts`, `e2e_f1.test.ts`).

**Fora do escopo:** checkpoint SDXL real e prévia de mídia (change 4), clipe Ken Burns (change 5),
player de áudio e etapa Montagem completa (change 6), CORS e token (change 8), ETA por histórico
de duração, WebSocket do ComfyUI.
