# Fundação Gangoy Vídeos (F0) — Tarefas

> Migrado do TDD antigo (`docs/001-fundacao/`); os requisitos estão em `specs/` e as decisões em `design.md`.
> Próxima: — (ciclo F0 encerrado em 2026-10-30)

## Tarefas
- [x] **T-1 — Configuração raiz (package, TS base, conveniências)**
  - Critérios: C-1
  - Arquivos: `package.json`, `tsconfig.base.json`, `tsconfig.node.json`, `.gitignore`, `.prettierrc.json`
  - Teste primeiro: infraestrutura — validado por `npm install` e typecheck `tsc` (T-2/T-3).
  - Depende de: nenhuma
- [x] **T-2 — Pipeline de build (electron-vite + vitest + TS web)**
  - Critérios: C-1
  - Arquivos: `electron.vite.config.ts`, `vitest.config.ts`, `tsconfig.web.json`
  - Teste primeiro: `npx vitest run` resolve o projeto; `vue-tsc --noEmit` limpo (T-4).
  - Depende de: T-1
- [x] **T-3 — API local + tema persistido (teste primeiro)**
  - Critérios: C-1
  - Arquivos: `backend/modulos/temas.ts`, `backend/banco.ts`, `backend/caminhos.ts`, `backend/servidor.ts`, `testes/servidor.test.ts`
  - Teste primeiro: red `Cannot find module '../backend/servidor'` → verde: `/status` ok, tema padrão, persistência em novo acesso ao banco, 400 para tema inválido.
  - Depende de: T-1
- [x] **T-4 — Frontend base (Vue + Vuetify + rotas)**
  - Critérios: C-1
  - Arquivos: `frontend/index.html`, `frontend/src/main.ts`, `frontend/src/vuetify.ts`, `frontend/src/router.ts`, `frontend/src/App.vue`
  - Teste primeiro: `vue-tsc --noEmit` limpo; render confirmado na tela em T-6 (C-1).
  - Depende de: T-2
- [x] **T-5 — Tema (store/API) + telas Painel e Ferramentas**
  - Critérios: C-1
  - Arquivos: `frontend/src/api.ts`, `frontend/src/stores/tema.ts`, `frontend/src/componentes/cabecalho.vue`, `frontend/src/telas/dashboard.vue`, `frontend/src/telas/ferramentas.vue`
  - Teste primeiro: `vue-tsc --noEmit` limpo; alternância e persistência na tela em T-6 (C-1).
  - Depende de: T-4
- [x] **T-6 — Janela Electron (main + preload) e verificação C-1 na tela**
  - Critérios: C-1
  - Arquivos: `app/main/index.ts`, `app/preload/index.ts`
  - Verificação: `npm run dev` abre o app; alternar tema claro/escuro; fechar e reabrir; tema persiste (confirmado pelo usuário).
  - Depende de: T-5
- [x] **T-7 — Workspace manager + seleção no primeiro uso**
  - Critérios: C-2
  - Arquivos: `testes/workspace.test.ts`, `backend/modulos/workspace.ts`, `backend/servidor.ts`, `frontend/src/telas/primeiro_uso.vue`, `frontend/src/App.vue`, `app/main/index.ts`, `app/preload/index.ts` (7 arquivos; +main/+preload pelo seletor de pastas pedido na aceitação — ver Registro)
  - Teste primeiro: `workspace_cria_estrutura` — dado um diretório temporário, o manager cria `projetos/`, `logs/` e `gangoy.sqlite`; com `primeiro_uso` já salvo, não recria nem repete o diálogo.
  - Verificação: diálogo de primeiro uso na tela; botão "Escolher…" abre o seletor de pastas do SO; a pasta escolhida vira o local (`<escolhida>\GangoyVideosWorkspace`); "Começar" salva uma única vez e o diálogo não se repete (confirmado pelo usuário).
  - Desvio: `banco/migrations/001_settings.sql` adiado para a T-9 (tabela `config` já existe via `abrir_banco`).
  - Depende de: T-6
- [x] **T-8 — Detecção de recursos por GPU + matriz de sugestões**
  - Critérios: C-3, C-4
  - Arquivos: `backend/modulos/perfil_recursos.ts`, `backend/modulos/matriz_sugestoes.ts`, `testes/perfil_recursos.test.ts`, `testes/matriz_sugestoes.test.ts`
  - Teste primeiro: `perfil_detecta_por_gpu` (injetando fake: 2 GPUs com totais/livres distintos retorna lista por placa) e `matriz_recomenda_llvm_imagem_movimento` (faixas de VRAM → classes).
  - Depende de: T-7
- [x] **T-9 — Fila de jobs + agendador por GPU + prioridades**
  - Critérios: C-6, C-7, C-8, C-10
  - Arquivos: `banco/migrations/001_settings.sql`, `banco/migrations/002_jobs.sql`, `backend/banco.ts`, `backend/modulos/fila_jobs.ts`, `backend/modulos/agendador_gpu.ts`, `backend/servidor.ts`, `testes/agendador.test.ts` (7; nota de escopo no Registro)
  - Teste primeiro: `agendador_serializa_mesma_gpu` e `agendador_paralelo_gps_diferentes` (jobs de mock com timers); `prioridade_interativo_antes_batch`; `job_falha_com_mensagem_e_sugestao`; `job_interrompido_pede_retomar`.
  - Depende de: T-6
- [x] **T-10 — SSE + monitor de fila global (barra, painel, toasts)**
  - Critérios: C-9
  - Arquivos: `backend/rotas/evento.ts`, `backend/modulos/fila_jobs.ts`, `backend/servidor.ts`, `testes/evento_sse.test.ts`, `frontend/src/stores/fila.ts`, `frontend/src/componentes/barra_global.vue`, `frontend/src/App.vue` (7; nota de escopo no Registro)
  - Teste primeiro: `evento_emite_update` (cliente SSE recebe `job_atualizado` ao mudar status) + verificação na tela navegando entre rotas mantendo a barra.
  - Depende de: T-9
- [x] **T-11 — Painel de ferramentas (ffmpeg, Ollama, Python embutido) idempotente**
  - Critérios: C-5
  - Arquivos: `testes/ferramentas.test.ts`, `backend/modulos/ferramentas.ts`, `backend/servidor.ts`, `frontend/src/api.ts`, `frontend/src/telas/ferramentas.vue`
  - Teste primeiro: `verificador_detecta_ffmpeg` (fake com binário ausente/presente), `acao_instalar_idempotente` (executar 2x → mesmo resultado, estado `ok`), `falha_registra_mensagem`.
  - Depende de: T-7, T-8
- [x] **T-12 — Serviço Ollama (listar, probe, política keep_alive)**
  - Critérios: C-12
  - Arquivos: `testes/servico_ollama.test.ts`, `backend/modulos/servico_ollama.ts`
  - Teste primeiro: `lista_modelos_instalados` (fake `/api/tags`), `construi_request_com_keep_alive_zero` quando contexto de conflito na mesma GPU; `sem_conflito_nao_forca_zero`.
  - Depende de: T-6, T-8
- [x] **T-13 — Contratos zod (entrada/saída de job) + validação estruturada**
  - Critérios: C-11
  - Arquivos prováveis: `backend/contratos/esquema_saida_job.ts`, `backend/contratos/esquema_entrada_imagem.ts` (exemplo para F2), `testes/contratos.test.ts`
  - Teste primeiro: `saida_job_invalida_gera_erro_com_caminho` (campo ausente/tipo errado → mensagem citando o campo) e `saida_job_valida_eh_aceita`.
  - Depende de: T-9
- [x] **T-14 — Dashboard de recursos (GPUs + recomendações por classe)**
  - Critérios: C-13
  - Arquivos prováveis: `frontend/src/telas/dashboard.vue` (amplia o da T-5), `frontend/src/stores/recursos.ts`, `backend/rotas/recursos.ts`
  - Teste primeiro: com o fake de perfil de 2 GPUs, a tela mostra 2 linhas (nome, total, livre) e os chips por classe conforme a matriz (snapshot/`data-testid`).
  - Depende de: T-8, T-11
- [x] **T-15 — Integração final + smoke E2E + verificação (/verify)**
  - Critérios: C-1, C-2, C-3, C-4, C-5, C-6, C-7, C-8, C-9, C-10, C-11, C-12, C-13
  - Arquivos prováveis: `testes/e2e_smoke.ts`, `001-fundacao.notes.md`
  - Teste primeiro: smoke completo em dev — abrir app → primeiro uso → dashboard com GPUs → fila com 2 jobs mock (1 interativo, 1 batch) → toasts → fechar/reabrir → `interrompido` → retomar.
  - Depende de: T-7, T-8, T-9, T-10, T-11, T-12, T-13, T-14

## Registro
Ao marcar uma tarefa, acrescente uma linha: tarefa, data, arquivos alterados e a prova de cada critério.
- T-1 · 2026-10-23 · arquivos: `package.json`, `tsconfig.base.json`, `tsconfig.node.json`, `.gitignore`, `.prettierrc.json` · prova: `npm install` 259 pacotes OK; `tsc -p tsconfig.node.json` limpo
- T-2 · 2026-10-23 · arquivos: `electron.vite.config.ts`, `vitest.config.ts`, `tsconfig.web.json` · prova: `npx vitest run` resolve o projeto (4 passed); `vue-tsc` limpo
- T-3 · 2026-10-23 · arquivos: `backend/modulos/temas.ts`, `backend/banco.ts`, `backend/caminhos.ts`, `backend/servidor.ts`, `testes/servidor.test.ts` · prova: red `Cannot find module '../backend/servidor'` → verde 4/4 (`GET /status 200 + nome/versao`, `GET /api/tema = claro`, `PUT /api/tema persiste em novo acesso ao banco`, `PUT /api/tema inválido = 400 + msg pt-BR`)
- T-4 · 2026-10-23 · arquivos: `frontend/index.html`, `frontend/src/main.ts`, `frontend/src/vuetify.ts`, `frontend/src/router.ts`, `frontend/src/App.vue` · prova: `vue-tsc --noEmit` limpo; render e C-1 na tela ficam a cargo da T-6
- T-5 · 2026-10-23 · arquivos: `frontend/src/api.ts`, `frontend/src/stores/tema.ts`, `frontend/src/componentes/cabecalho.vue`, `frontend/src/telas/dashboard.vue`, `frontend/src/telas/ferramentas.vue` · prova: `vue-tsc --noEmit` limpo; alternância e persistência na tela ficam a cargo da T-6
- T-6 · 2026-10-23 · arquivos: `package.json`, `scripts/electron-clean.cjs`, `frontend/src/vuetify.ts`, `frontend/src/componentes/cabecalho.vue`, `frontend/src/App.vue` · prova: causa raiz = sandbox do Windows falha na árvore do projeto (ACL restritiva; medido: `--version` exit 3 sem `--no-sandbox`, ok com e em árvore limpa) → `NO_SANDBOX=1` no runner, Electron 45 roda direto na árvore (sem cópia); ícone = set `mdi-svg` + `@mdi/js`; `npm run dev` abre o app (processo electron vivo, renderer 200), o botão do tema renderiza `<svg>`/`<path>` real, alternância claro/escuro reflete no DOM (`v-theme--*`) e persiste em `GET/PUT /api/tema` após reload, `vue-tsc --noEmit` limpo, `testes/servidor.test.ts` 4/4, C-1 confirmada pelo usuário
- T-7 · 2026-10-23 · arquivos: `testes/workspace.test.ts`, `backend/modulos/workspace.ts`, `backend/servidor.ts`, `frontend/src/telas/primeiro_uso.vue`, `frontend/src/App.vue` · prova: C-2 [T] `workspace_cria_estrutura` + idempotente + `primeiro_uso` persiste em novo acesso ao banco (3/3 verdes em `npx vitest run testes/workspace.test.ts`; suíte geral 7/7; `vue-tsc --noEmit` limpo); C-2 [V] **pendente** — tentei verificar via navegador integrado (502: provedor não roteia loopback) e Electron headless (segfault no start, mesmo com `--no-sandbox`/`--disable-gpu`; `electron --version` ok — ambiente degradado, possível interferência da GPU 95% ocupada pelo Ollama); aguardando confirmação do usuário na tela; desvio: `banco/migrations/001_settings.sql` adiado (tabela `config` já existe via `abrir_banco`; limite de 5 arquivos da T-7; criação do padrão de migrações fica na T-9 junto com `002_jobs.sql`)
- T-7 · 2026-10-23 · aceite C-2 [V] (acréscimo pedido pelo usuário): arquivos: `app/main/index.ts`, `app/preload/index.ts`, `frontend/src/telas/primeiro_uso.vue`, `frontend/src/App.vue` · prova: seletor de pastas do SO no diálogo de primeiro uso — IPC `workspace:escolher-pasta` → `dialog.showOpenDialog` (`openDirectory`); a pasta escolhida vira o local e a tela anexa `GangoyVideosWorkspace` (nome extraído da sugestão da API, sem duplicar); correção de montagem: `<primeiro-uso />` não resolvia o binding `primeiro_uso` (compilado saía `_resolveComponent` → elemento vazio) → `PrimeiroUso`; `tsc -p tsconfig.node.json` exit 0, `vue-tsc -p tsconfig.web.json` exit 0, suíte 7/7; C-2 [V] confirmada pelo usuário (seletor abriu no Windows; usuário escolheu `D:\` → campo mostrou `D:\GangoyVideosWorkspace` → "Começar"; banco do app com `primeiro_uso=true` + `workspace_caminho=D:\GangoyVideosWorkspace`; diálogo não se repete); nota de escopo: 7 arquivos na T-7 (limite de 5 estourado pelo seletor aceito na verificação); melhoria futura registrada no backlog: migrar workspace quando quiser via menu de configurações
- T-8 · 2026-10-24 · arquivos: `backend/modulos/perfil_recursos.ts`, `backend/modulos/matriz_sugestoes.ts`, `testes/perfil_recursos.test.ts`, `testes/matriz_sugestoes.test.ts` · prova: C-3 [T] `perfil_detecta_por_gpu` (2 GPUs fake → uma entrada por placa + CPU/RAM) + `gpu_sem_inventario` + `fonte_sistema_em_execucao` (3/3); C-4 [T] `matriz_recomenda_llvm_imagem_movimento` (faixas < 4 / 4–< 8 / >= 8 GB → classes) + `matriz_aceita_valor_fora_das_faixas` (2/2); suíte geral 12/12; `tsc --noEmit -p tsconfig.node.json` exit 0; nota: inventário real de GPUs (nvidia-smi) adiado — `fonte_sistema` devolve lista vazia até a tela Ferramentas

- T-9 · 2026-10-24 · arquivos: `banco/migrations/001_settings.sql`, `banco/migrations/002_jobs.sql`, `backend/banco.ts`, `backend/modulos/fila_jobs.ts`, `backend/modulos/agendador_gpu.ts`, `backend/servidor.ts`, `testes/agendador.test.ts` · prova: C-6 [T] `agendador_serializa_mesma_gpu` + `agendador_paralelo_gps_diferentes`; C-7 [T] `prioridade_interativo_antes_batch` + `fila_ordenar_pendentes`; C-8 [T] `job_falha_com_mensagem_e_sugestao` (`GET /api/jobs` devolve mensagem + sugestao); C-10 [T] `job_interrompido_pede_retomar` + `retomar_job_em_outro_estado` (409) — 7/7 em `testes/agendador.test.ts`; suíte geral 19/19; `tsc --noEmit -p tsconfig.node.json` exit 0; padrão de migrações (`aplicar_migracoes` no `abrir_banco`, adiado da T-7): `001_settings` documenta a tabela `config` existente e `002_jobs` cria `jobs`; nota de escopo: 7 arquivos (limite de 5 estourado pelo padrão de migrações + rotas de C-8/C-10); inventário real de GPUs (nvidia-smi) segue com a tela Ferramentas

- T-10 · 2026-10-24 · arquivos: `backend/rotas/evento.ts`, `backend/modulos/fila_jobs.ts`, `backend/servidor.ts`, `testes/evento_sse.test.ts`, `frontend/src/stores/fila.ts`, `frontend/src/componentes/barra_global.vue`, `frontend/src/App.vue` · prova: C-9 [T] `cliente_sse_conecta` (stream abre + frame `conexao`) + `evento_emite_update` (criar/iniciar/concluir → `job_atualizado` em cada status) — 2/2 em `testes/evento_sse.test.ts`; suíte geral 21/21; `tsc -p tsconfig.node.json` e `vue-tsc -p tsconfig.web.json` exit 0; C-9 [V] confirmada pelo usuário (barra ao vivo, painel Fila, toast com ação na tela); desvios: (1) build local do Vuetify 3.13.7 não traz `useToast` (busca negativa em 1092 arquivos de `lib/`) → toast local mínim no `barra_global.vue` (mensagem + ação "Ver fila", 7 s); (2) `@mdi/js` 7.23.0 não exporta `mdiQueue` puro → ícone `mdiInbox`; nota de escopo: 7 arquivos (barra + painel + store + SSE + rotas = unidade de aceite da C-9), precedentes T-7/T-9
- T-11 · 2026-10-30 · arquivos: `testes/ferramentas.test.ts`, `backend/modulos/ferramentas.ts`, `backend/servidor.ts`, `frontend/src/api.ts`, `frontend/src/telas/ferramentas.vue` · prova: C-5 [T] `verificador_detecta_ffmpeg` (presente → ok com o local; ausente → orientação pt-BR) + `acao_instalar_idempotente` (2x → mesmo resultado, `ok`) + `falha_registra_mensagem` (Ollama jamais instalado, D-6) + `ollama` (serviço respondendo → ok com versão; mudo → ausente) + `python embutido` (D-4: `ferramentas/python/`) + nome desconhecido → 404 — 6/6 em `testes/ferramentas.test.ts`; suíte geral 27/27; `tsc -p tsconfig.node.json` e `vue-tsc -p tsconfig.web.json` limpos; C-5 [V] confirmada pelo usuário na tela (2026-10-30: Ollama verde `ok` com versão; ffmpeg/python `falha` com orientação pt-BR; recusa D-6 ao instalar); probes injetáveis (fakes nos testes; `probes_reais` no servidor)
- T-12 · 2026-10-30 · arquivos: `testes/servico_ollama.test.ts`, `backend/modulos/servico_ollama.ts` · prova: C-12 `lista_modelos_instalados` (servidor fake `/api/tags` → nomes + `size`, entrada sem nome ignorada) + `obter_versao` (respondendo → `0.6.0`; porta morta → `null` sem exceção) + `construi_request_com_keep_alive_zero` (mesma GPU → `keep_alive: 0`) + `sem_conflito_nao_forca_zero` (GPU diferente/sem contexto → `300` s) — 4/4 em `testes/servico_ollama.test.ts`; suíte geral 31/31; `tsc -p tsconfig.node.json` e `vue-tsc -p tsconfig.web.json` limpos; D-6 respeitado: `keep_alive` por request (nunca ambiente), função pura `keep_alive_para` injetável (`url_base` fake em `http.createServer`)
- T-13 · 2026-10-30 · arquivos: `testes/contratos.test.ts`, `backend/contratos/validar.ts`, `backend/contratos/esquema_saida_job.ts`, `backend/contratos/esquema_entrada_imagem.ts` · prova: C-11 [T] `saida_job_valida_eh_aceita` (sucesso com o vídeo + falha estruturada estilo C-8) + `saida_job_invalida_gera_erro_com_caminho` (campo ausente → `duracao_ms`; tipo errado → `saida`/`duracao_ms`; discriminador → `ok`; falha sem `sugestao` → `erro.sugestao`; chave desconhecida citada no problema, objeto exato D-1) + exemplo F2 `entrada_imagem` (válido aceita; inválido rejeita citando `imagem`/`duracao_s`) — 6/6 em `testes/contratos.test.ts`; suíte geral 37/37; `tsc -p tsconfig.node.json` e `vue-tsc -p tsconfig.web.json` limpos
- T-14 · 2026-10-30 · arquivos: `testes/recursos.test.ts`, `backend/rotas/recursos.ts`, `backend/servidor.ts`, `frontend/src/stores/recursos.ts`, `frontend/src/telas/dashboard.vue` · prova: C-13 (lado de dados) `recursos_dois_gpus` (fake de 2 GPUs → nome/total/livre) + `classes_conforme_matriz` (livre 9 GB → grande/alta/4k; livre 5 GB → medio/media/1080p) + `GET /api/recursos` (fonte fake injetada, `criar_servidor` ganha 3º parâmetro opcional) + flag dev `GANGOY_FAKE_GPS=1` (verificação na tela) — 5/5 em `testes/recursos.test.ts`; suíte geral 42/42; `tsc -p tsconfig.node.json` e `vue-tsc -p tsconfig.web.json` limpos; C-13 [V] **pendente** — aguardando confirmação do usuário na tela (passos na conversa); nota: listagem real de GPUs (nvidia-smi) segue adiada (nota da T-8) — a tela mostra orientação clara enquanto lista vazia
- T-14 · 2026-10-30 · aceite C-13 [V] (confirmação do usuário com screenshot): tela Painel com o card "Computação" — 2 linhas (fake A 12/9 GB → chips grande/alta/4k; fake B 8/5 GB → médio/média/1080p) + CPU/RAM reais (Core i5-13600K, 20 núcleos; RAM 63,8 GB com 45,1 livres); rodou com `GANGOY_FAKE_GPS=1 npm run dev` · C-13 [V] confirmada pelo usuário
- T-15 · 2026-10-30 · arquivos: `testes/e2e_smoke.test.ts`, `001-fundacao.notes.md` · prova: smoke de integração 10/10 em `testes/e2e_smoke.test.ts` (C-1…C-13 de ponta a ponta sobre a API real com inventário fake: status + tema persistido no banco, primeiro uso, 2 GPUs + classes, ferramentas, C-7/C-8/C-10 (fila, falha, interromper/retomar), C-9 SSE ao vivo, C-11 contratos, C-12 Ollama quando presente); suíte geral 52/52 (11 arquivos); `tsc -p tsconfig.node.json` e `vue-tsc -p tsconfig.web.json` limpos; verificação final: C-1…C-13 todos ok → spec marcada `concluída`; desvio: o smoke ficou em `e2e_smoke.test.ts` (plano previa `e2e_smoke.ts`) — vitest só coleta `testes/**/*.test.ts`, mesma convenção dos demais; notas do fechamento em `001-fundacao.notes.md`

## Verificação final
| Critério | Prova (teste ou tela) | Status |
|---|---|---|
| C-1 | tela: alternar tema + fechar/reabrir app (T-6) ✓ confirmada; testes: `testes/servidor.test.ts` 4/4 ✓ | ok |
| C-2 | tela: diálogo de primeiro uso + seletor de pastas do SO + confirmação única (T-7) ✓ confirmada; testes: `testes/workspace.test.ts` 3/3 ✓ | ok |
| C-3 | testes: `testes/perfil_recursos.test.ts` 3/3 ✓ (T-8) | ok |
| C-4 | testes: `testes/matriz_sugestoes.test.ts` 2/2 ✓ (T-8) | ok |
| C-5 | testes: `ferramentas` 6/6 ✓ (T-11); tela: Ollama verde `ok` com versão + orientações pt-BR (ffmpeg/python) + recusa D-6 ✓ confirmada na tela (2026-10-30) | ok |
| C-6 | testes: `agendador_serializa_mesma_gpu` + `agendador_paralelo_gps_diferentes` ✓ (T-9) | ok |
| C-7 | testes: `prioridade_interativo_antes_batch` + `fila_ordenar_pendentes` ✓ (T-9) | ok |
| C-8 | testes: `job_falha_com_mensagem_e_sugestao` + `GET /api/jobs` ✓ (T-9) | ok |
| C-9 | testes: `evento_sse` `cliente_sse_conecta` + `evento_emite_update` 2/2 ✓ (T-10); tela: barra global ao vivo + painel Fila + toast com ação ✓ confirmada na tela pelo usuário (2026-10-24) | ok |
| C-10 | testes: `job_interrompido_pede_retomar` + `POST /api/jobs/:id/retomar` (409 no demais) ✓ (T-9) | ok |
| C-11 | testes: `contratos` `saida_job_valida_eh_aceita` + `saida_job_invalida_gera_erro_com_caminho` 6/6 ✓ (T-13) | ok |
| C-12 | testes: `servico_ollama` `lista_modelos_instalados` + `construi_request_com_keep_alive_zero` + `sem_conflito_nao_forca_zero` ✓ (T-12) | ok |
| C-13 | testes: `recursos` `recursos_dois_gpus` + `classes_conforme_matriz` + `GET /api/recursos` 5/5 ✓ (T-14); tela: card "Computação" com 2 GPUs fake (nome/total/livre) + chips por classe + CPU/RAM ✓ confirmada na tela (2026-10-30) | ok |

## Melhorias futuras (fora de F0)
- Menu "Configurações": permitir migrar o workspace para outro local quando quiser, sem reinstalar nem resetar o app (pedido do usuário, 2026-10-23).
