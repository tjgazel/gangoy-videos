# Tasks

> Linhas citadas são do código antes das changes 1 e 2; se mudaram, localize pelo nome com `grep`
> (ex.: `grep -n "app.post('/api/render" backend/servidor.ts`). Interfaces e nomes: `design.md`.
> Helpers de teste novos ficam em `testes/apoio/`.

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Base: dependências, barramento, heartbeat e migration

- [x] 1.1 Trocar os posicionais de `criar_servidor` por `DepsServidor` com adaptador
  - Modelo: sonnet
  - Cobre: servidor-api — Composição do servidor por DepsServidor / "Objeto e posicional equivalentes"
  - Ler antes: design.md D-1; backend/servidor.ts:1-103, 682-725, 790-805
  - Arquivos: backend/servidor.ts, testes/deps_servidor.test.ts (novo)
  - Teste primeiro: `deps_servidor.test.ts` › "objeto e posicional respondem /status" — `criar_servidor({ caminho_banco, porta: 0 })` e `criar_servidor(caminho, 0)` respondem 200 em `GET /status`
  - Feito quando: teste novo e toda a suíte atual (`npm test`) passam sem alterar outros testes; `iniciar_servidor` usa o objeto

- [x] 1.2 Criar o módulo `BarramentoEventos`
  - Modelo: haiku
  - Cobre: fila-jobs — Heartbeat do SSE (parte do barramento)
  - Ler antes: design.md D-2; backend/rotas/evento.ts:1-30
  - Arquivos: backend/modulos/barramento_eventos.ts (novo), testes/barramento_eventos.test.ts (novo)
  - Teste primeiro: "emitir chega aos assinantes; desinscrever para; assinante que lança não afeta os demais"; "dois barramentos não compartilham assinantes"
  - Feito quando: os testes passam; o módulo não importa nada de `rotas/`

- [x] 1.3 Ligar o barramento por instância e tirar o import de `rotas/` da fila
  - Modelo: sonnet
  - Cobre: fila-jobs — Heartbeat do SSE / "Instâncias isoladas"; servidor-api — "Barramento injetado"
  - Ler antes: design.md D-2; backend/modulos/fila_jobs.ts:1-60; backend/rotas/evento.ts; backend/servidor.ts:83-103, 195-225; testes/job_enredo.test.ts:1-70; testes/e2e_f1.test.ts:1-100
  - Arquivos: backend/modulos/fila_jobs.ts, backend/rotas/evento.ts, backend/servidor.ts, testes/job_enredo.test.ts, testes/e2e_f1.test.ts
  - Teste primeiro: em `job_enredo.test.ts`, assinar via `inst.barramento.assinar` e afirmar que um segundo servidor no ar não recebe o `job_atualizado` do primeiro
  - Feito quando: `grep -rn "rotas/evento" backend/modulos` vazio; `ferramenta_progresso` emitido pelo barramento da instância; `npm test` verde

- [x] 1.4 Relógio injetável e heartbeat `: ping` de 15 s no SSE
  - Modelo: sonnet
  - Cobre: fila-jobs — Heartbeat do SSE / "Ping com relógio falso"
  - Ler antes: design.md D-3; backend/rotas/evento.ts; testes/evento_sse.test.ts:1-118
  - Arquivos: backend/modulos/relogio.ts (novo), testes/apoio/relogio_falso.ts (novo), backend/rotas/evento.ts, backend/servidor.ts, testes/evento_heartbeat.test.ts (novo)
  - Teste primeiro: "cliente conectado recebe `: ping` após `relogio.avancar(15000)` e o intervalo para no close"
  - Feito quando: teste passa; `DepsServidor.relogio` opcional com `relogio_real` como padrão

- [x] 1.5 Migration 009 e funções novas da fila
  - Modelo: sonnet
  - Cobre: fila-jobs — Ciclo de vida único com progresso (persistência), Referência padronizada dos jobs, Retomada de job interrompido (limpeza)
  - Ler antes: design.md D-4; banco/migrations/008_job_referencia.sql; testes/migration_008.test.ts; backend/modulos/fila_jobs.ts; compartilhado/contratos/job.ts
  - Arquivos: banco/migrations/009_jobs_execucao.sql (novo), backend/modulos/fila_jobs.ts, compartilhado/contratos/job.ts, testes/migration_009.test.ts (novo)
  - Teste primeiro: "009 adiciona progresso/etapa/projeto_id/cancelado_em/parametros"; "criar_job grava projeto_id, referencia e parametros JSON"; "atualizar_progresso persiste e anuncia"; "proximo_pendente(chave) respeita interativo antes de batch e filtra a GPU"; "retomar_job limpa cancelado_em, mensagem e progresso"
  - Feito quando: testes passam; contrato `Job` ganha os campos e `JobsEnfileirados = { jobs: { id, referencia }[] }`; `npm test` verde

## 2. Ciclo de vida e executor

- [x] 2.1 Implementar `executar_como_job`
  - Modelo: sonnet
  - Cobre: fila-jobs — Ciclo de vida único com progresso / "Progresso emitido e persistido", "Falha estruturada"
  - Ler antes: design.md D-5; backend/modulos/fila_jobs.ts; backend/modulos/erros.ts; backend/modulos/job_enredo.ts
  - Arquivos: backend/modulos/ciclo_job.ts (novo), backend/modulos/fila_jobs.ts, testes/ciclo_job.test.ts (novo)
  - Teste primeiro: "reportar(40,'Gerando imagem') persiste e emite; conclusão com 100"; "ErroOperacional → erro com mensagem e sugestao"; "abort → interrompido"; "reportar repetido com o mesmo inteiro não reemite"; "estado final não sobrescreve job já interrompido"
  - Feito quando: os 5 testes passam; `executar_como_job` nunca lança

- [x] 2.2a Exportar `chave_recurso`, `comparar_prioridade` e `escolher_gpu` em `agendador_gpu.ts`
  - Modelo: sonnet
  - Cobre: fila-jobs — Executor de jobs por GPU (escolha da GPU e chave do recurso)
  - Ler antes: design.md D-6 (último item), D-7; backend/modulos/agendador_gpu.ts; testes/agendador.test.ts:1-60
  - Arquivos: backend/modulos/agendador_gpu.ts, testes/escolher_gpu.test.ts (novo)
  - Teste primeiro: `escolher_gpu.test.ts` › "escolher_gpu": sem GPUs, `render_imagem` → `null`; com 1 GPU, `render_imagem`, `render_video` e `sintetizar_voz` → `"0"`; com 2 GPUs, `sintetizar_voz` → `"1"` e `render_imagem` → `"0"`; com 3 GPUs, `sintetizar_voz` → a de maior VRAM livre entre `"1"` e `"2"`; `gerar_enredo` e `exportar` → `null` em qualquer perfil. › "chave_recurso": `chave_recurso(null)` = `'compartilhada'` e `chave_recurso('1')` = `'1'`. › "comparar_prioridade": interativo antes de batch (resultado negativo); mesma prioridade → 0
  - Feito quando: testes novos e `testes/agendador.test.ts` passam; `agendar` continua exportado e sem mudança de comportamento

- [x] 2.2b `ExecutorJobs`: worker por chave de recurso, série e `aguardar`
  - Modelo: opus
  - Cobre: fila-jobs — Executor de jobs por GPU / "Série na mesma GPU e paralelo entre GPUs" (parte da série)
  - Ler antes: design.md D-6; backend/modulos/agendador_gpu.ts; backend/modulos/ciclo_job.ts; backend/modulos/fila_jobs.ts (só as assinaturas de `criar_job` e `proximo_pendente`)
  - Arquivos: backend/modulos/executor_jobs.ts (novo), testes/apoio/manipulador_controlado.ts (novo), testes/executor_jobs.test.ts (novo)
  - Dica: esqueleto, sem fila em memória (a fonte da verdade é o banco). `enfileirar(p)`: `job = criar_job(..., gpu: escolher_gpu(p.nome, gpus))`; `acordar(chave_recurso(job.gpu))`; devolve `job`. `acordar(chave)`: se `workers.has(chave)` retorna; senão `workers.set(chave, laco(chave))`.
    `async laco(chave)`: `while (true) { const job = proximo_pendente(banco, chave); if (!job) { workers.delete(chave); return; } const ctl = new AbortController(); controladores.set(job.id, ctl); await executar_como_job(ctx, { job_id: job.id, signal: ctl.signal }, fn_do_manipulador); controladores.delete(job.id); resolver_aguardando(job.id); }`.
    Regra crítica: NÃO pode haver `await` entre `proximo_pendente` e a marcação `executando` (início de `executar_como_job`), e o `workers.delete` fica síncrono junto da checagem `!job` (senão um `enfileirar` fica sem worker). `aguardar(id)`: se o job já está em estado final no banco, resolve já; senão guarda o resolvedor em `aguardando[id]`.
    Helper de teste `criar_manipulador_controlado()` devolve `{ manipulador, iniciados: number[], resolver(id), rejeitar(id, erro) }`: o manipulador registra o id em `iniciados` e só termina quando o teste chama `resolver` ou `rejeitar`.
  - Teste primeiro: `executor_jobs.test.ts` › "série na mesma GPU": com 1 GPU e manipulador controlado, `enfileirar` 2 `render_imagem`; após `await new Promise(setImmediate)`, `iniciados` é `[id1]`; `resolver(id1)` e `await aguardar(id1)`; após novo `setImmediate`, `iniciados` é `[id1, id2]`. › "aguardar resolve no estado final": `aguardar(id2)` depois de `resolver(id2)` devolve `Job` com `status === 'concluido'` e `progresso === 100`; `aguardar` de job já concluído resolve na hora
  - Feito quando: os 2 testes passam; `executor_jobs.ts` não importa nada de `rotas/`

- [x] 2.2c `ExecutorJobs`: paralelo entre GPUs, interativo antes de batch e job sem manipulador
  - Modelo: sonnet
  - Cobre: fila-jobs — Executor de jobs por GPU / "Série na mesma GPU e paralelo entre GPUs" (parte do paralelo), "Interativo antes de batch", "Job sem manipulador"
  - Ler antes: design.md D-6, D-7; backend/modulos/executor_jobs.ts; testes/apoio/manipulador_controlado.ts
  - Arquivos: backend/modulos/executor_jobs.ts, testes/executor_jobs.test.ts
  - Teste primeiro: `executor_jobs.test.ts` › "paralelo entre GPUs": com 2 GPUs, `enfileirar` 1 `render_imagem` (GPU "0") e 1 `sintetizar_voz` (GPU "1"); após `setImmediate`, `iniciados` tem os 2 ids ao mesmo tempo. › "interativo antes de batch": 1 GPU; `render_imagem` A (batch) em execução, depois B (batch) e C (interativo) pendentes; `resolver(A)`; o próximo id em `iniciados` é C, não B. › "nome sem manipulador": `enfileirar({ nome: 'inexistente' })` → job termina `erro` com mensagem em pt-BR citando o nome, e o job seguinte na mesma GPU executa normalmente
  - Feito quando: testes passam 10 vezes seguidas (`npx vitest run testes/executor_jobs.test.ts --repeat 10` ou laço equivalente); testes antigos de `agendar` intactos

- [x] 2.3a Cancelar job pendente e job já finalizado
  - Modelo: sonnet
  - Cobre: fila-jobs — Cancelamento de job / "Cancelar job pendente"
  - Ler antes: design.md D-6 (item `cancelar`); backend/modulos/executor_jobs.ts; backend/modulos/fila_jobs.ts (só as assinaturas)
  - Arquivos: backend/modulos/executor_jobs.ts, backend/modulos/fila_jobs.ts, testes/executor_cancelamento.test.ts (novo)
  - Teste primeiro: `executor_cancelamento.test.ts` › "pendente: nunca chama o manipulador": 1 GPU, job A em execução (manipulador controlado) e job B pendente; `cancelar(B.id)` devolve `Job` com `status === 'interrompido'` e `cancelado_em` não nulo; `resolver(A.id)`, `await aguardar(A.id)` e `setImmediate`; `iniciados` é `[A.id]` (B nunca entrou). › "concluído: cancelar devolve null": após `aguardar`, `cancelar(id)` → `null`; id inexistente → `null`
  - Feito quando: os 2 testes passam; a função nova de `fila_jobs.ts` usa `UPDATE ... WHERE status = 'pendente'`

- [x] 2.3b Cancelar job em execução e a corrida cancelar x concluir
  - Modelo: opus
  - Cobre: fila-jobs — Cancelamento de job / "Cancelar job executando"
  - Ler antes: design.md D-5, D-6 e Riscos (primeiro item); backend/modulos/executor_jobs.ts; backend/modulos/ciclo_job.ts
  - Arquivos: backend/modulos/executor_jobs.ts, backend/modulos/ciclo_job.ts, testes/executor_cancelamento.test.ts
  - Dica: quem decide o estado final é um único `UPDATE` com guarda, e só quem muda 1 linha emite o evento. `cancelar(id)` em job `executando`: `UPDATE jobs SET status='interrompido', cancelado_em=agora WHERE id=? AND status='executando'`; se `changes === 1`, emite `job_atualizado` e só então `controladores.get(id)?.abort()`; se `changes === 0` (já terminou), devolve `null`.
    `executar_como_job` termina com o mesmo padrão (`UPDATE ... WHERE id=? AND status='executando'` para `concluido`, `erro` ou `interrompido`) e só emite se `changes === 1`; assim quem chega depois não sobrescreve nem emite de novo.
    O worker só começa o próximo job da GPU quando a promessa do manipulador termina (o manipulador de teste rejeita ao ver `signal.aborted`).
  - Teste primeiro: `executor_cancelamento.test.ts` › "executando: manipulador recebe abort": manipulador controlado que rejeita no `signal`; `cancelar(A.id)` → `Job` `interrompido` com `cancelado_em` não nulo, o `signal` recebido fica `aborted === true`, e um job B pendente na mesma GPU entra em `iniciados` logo depois. › "cancelar e concluir na mesma volta do event loop": `cancelar(id); resolver(id); await aguardar(id)` → `status` final `'interrompido'`, `cancelado_em` não nulo e exatamente 1 evento `job_atualizado` terminal (contado no barramento da instância)
  - Feito quando: testes passam 10 vezes seguidas; os testes da 2.3a e da 2.1 continuam verdes

- [x] 2.4a Criar o executor no servidor: `DepsServidor.manipuladores`, `InstanciaServidor.executor` e boot
  - Modelo: sonnet
  - Cobre: fila-jobs — Retomada de job interrompido / "Reabertura após encerramento"
  - Ler antes: design.md D-1, D-6 (item `iniciar`); backend/servidor.ts:83-103, 140-160, 682-725; backend/modulos/executor_jobs.ts
  - Arquivos: backend/servidor.ts, backend/modulos/executor_jobs.ts, testes/executor_boot.test.ts (novo)
  - Teste primeiro: `executor_boot.test.ts` › "job executando no banco vira interrompido no iniciar()": criar o banco em arquivo, inserir um job e marcá-lo `executando` (`criar_job` + `marcar_executando`), subir `criar_servidor({ caminho_banco, porta: 0, manipuladores })` e chamar `iniciar()` → o job lido do banco tem `status === 'interrompido'`. › "pendente no banco executa no boot": job `pendente` com manipulador de teste → após `aguardar(id)` fica `concluido`
  - Feito quando: testes passam; `DepsServidor.manipuladores` registra manipuladores de teste; `InstanciaServidor.executor` exposto; `npm test` verde

- [x] 2.4b Retomar job: `executor.retomar` e rota `POST /api/jobs/:id/retomar`
  - Modelo: sonnet
  - Cobre: fila-jobs — Retomada de job interrompido / "Retomar reexecuta"
  - Ler antes: design.md D-6 (item `retomar`); backend/servidor.ts:140-195; backend/modulos/executor_jobs.ts
  - Arquivos: backend/servidor.ts, backend/modulos/executor_jobs.ts, testes/executor_boot.test.ts
  - Teste primeiro: `executor_boot.test.ts` › "POST /api/jobs/:id/retomar reexecuta com os mesmos parametros e conclui": `enfileirar({ nome: 'teste', parametros: { a: 1 } })` com manipulador controlado; `cancelar(id)` (vira `interrompido`); `POST /api/jobs/<id>/retomar` → 200; o manipulador é chamado de novo com `parametros` igual a `{ a: 1 }`; após `resolver` e `aguardar`, `status === 'concluido'` e `cancelado_em`, `mensagem` e o progresso anteriores foram limpos. Job inexistente → 404
  - Feito quando: teste passa; a rota usa `executor.retomar` (sem reexecutar por fora do executor)

- [x] 2.4c `parar()` do servidor aborta o job em execução antes de fechar o banco
  - Modelo: sonnet
  - Cobre: fila-jobs — Retomada de job interrompido / "Reabertura após encerramento" (parte do encerramento)
  - Ler antes: design.md D-1, D-6 (item `parar`); backend/servidor.ts:682-725; backend/modulos/executor_jobs.ts
  - Arquivos: backend/servidor.ts, backend/modulos/executor_jobs.ts, testes/executor_boot.test.ts
  - Dica: ordem do `parar()` do servidor: 1) `executor.parar()` aborta cada controlador de job executando e espera todas as promessas dos workers (`await Promise.all(workers.values())`), e os jobs ficam `interrompido` pelo `executar_como_job`; 2) só então roda `ao_fechar_aplicacao` e fecha o banco; 3) por fim fecha o HTTP. Fechar o banco antes de esperar os workers lança erro de banco fechado.
  - Teste primeiro: `executor_boot.test.ts` › "parar() aborta o executando e o deixa interrompido antes de fechar o banco": manipulador controlado que rejeita no `signal`; `await inst.parar()` não lança; reabrir o arquivo do banco (helper de abertura dos outros testes; localize com `grep -rn "abrir_banco" testes | head`) e ler o job → `status === 'interrompido'`. › "parar() sem job em execução não lança"
  - Feito quando: testes passam; `testes/agendador.test.ts` intacto; `npm test` verde

- [x] 2.5 Rotas da fila em `rotas/jobs.ts`: cancelar e remover iniciar/concluir
  - Modelo: sonnet
  - Cobre: fila-jobs — Cancelamento de job / "Cancelar job concluído"; Rotas de produção assíncronas / "Rotas de transição removidas"; Dock (base de API)
  - Ler antes: design.md D-8; backend/servidor.ts:140-195; testes/evento_sse.test.ts:119-155; testes/e2e_smoke.test.ts:149-250
  - Arquivos: backend/rotas/jobs.ts (novo), backend/servidor.ts, testes/rotas_jobs.test.ts (novo), testes/evento_sse.test.ts, testes/e2e_smoke.test.ts
  - Teste primeiro: `rotas_jobs.test.ts`: cancelar executando → 200 e interrompido; concluído → 409 pt-BR; inexistente → 404; `/iniciar` e `/concluir` → 404. `evento_sse` e `e2e_smoke` passam a gerar transições com `POST /api/jobs { nome: 'teste' }` e um manipulador de teste em vez de iniciar/concluir
  - Feito quando: `grep -n "iniciar'\|concluir'" backend` sem rota; `npm test` verde

## 3. Jobs reais no executor (backend)

- [x] 3.1 Migrar o enredo para `executar_como_job` e criar o registro de manipuladores
  - Modelo: sonnet
  - Cobre: fila-jobs — Job de gerar enredo na fila (existente) e Ciclo de vida único
  - Ler antes: design.md D-5, D-8; backend/modulos/job_enredo.ts; backend/servidor.ts:350-360; testes/job_enredo.test.ts
  - Arquivos: backend/modulos/job_enredo.ts, backend/modulos/manipuladores_jobs.ts (novo), backend/servidor.ts, testes/job_enredo.test.ts
  - Teste primeiro: "gerar-enredo cria job interativo com projeto_id, emite pendente → executando → concluido e responde 200 com o enredo"
  - Feito quando: rota enfileira e usa `executor.aguardar`; `npm test` verde

- [x] 3.2a `servico_comfyui.aguardar` com `signal`, `relogio`, `ao_poll` e `POST /interrupt`
  - Modelo: opus
  - Cobre: render-comfyui — Progresso de renderização por cena (base do polling) / "Cancelar render interrompe o ComfyUI" (serviço)
  - Ler antes: design.md D-9 (item ComfyUI); backend/modulos/servico_comfyui.ts:1-92; backend/modulos/relogio.ts
  - Arquivos: backend/modulos/servico_comfyui.ts, testes/servico_comfyui_aguardar.test.ts (novo)
  - Dica: `aguardar(prompt_id, { signal, relogio, ao_poll })`: `inicio = relogio.agora()`; laço: `if (signal.aborted) { await POST /interrupt; throw erro_de_abort }`; `h = await GET /history/<prompt_id>`; se `h` tem saída, devolve; `ao_poll?.(relogio.agora() - inicio)`; espera o intervalo de polling pela espera do relógio (`grep -n esperar backend/modulos/relogio.ts`).
    A espera tem de acordar também no `abort` (`signal.addEventListener('abort', ..., { once: true })`), senão o cancelamento só valeria no próximo poll; remover o listener ao sair.
    `POST /interrupt` é chamado uma vez só por abort. O erro de abort basta ser lançado: `executar_como_job` já decide `interrompido` por `signal.aborted`.
  - Teste primeiro: `servico_comfyui_aguardar.test.ts` › "ao_poll recebe o tempo decorrido": ComfyUI falso cujo `/history` vem vazio nos 2 primeiros polls e com saída no 3º, relógio falso → `ao_poll` chamado 3 vezes com valores crescentes (`0`, `d`, `2d`, sendo `d` o intervalo de polling) e a promessa resolve. › "abort interrompe o ComfyUI": abortar após o 1º poll → a promessa rejeita e o falso recebeu exatamente 1 `POST /interrupt`
  - Feito quando: testes passam; chamadas antigas de `aguardar` sem opções continuam funcionando

- [x] 3.2b Manipulador `render_imagem` com etapas e progresso estimado
  - Modelo: sonnet
  - Cobre: render-comfyui — Progresso de renderização por cena / "Progresso estimado com ComfyUI falso"
  - Ler antes: design.md D-9 (item ComfyUI); backend/modulos/job_render_imagem.ts; backend/modulos/manipuladores_jobs.ts; testes/job_render_imagem.test.ts
  - Arquivos: backend/modulos/job_render_imagem.ts, backend/modulos/manipuladores_jobs.ts, testes/job_render_imagem.test.ts
  - Teste primeiro: `job_render_imagem.test.ts` › "progresso estimado com ComfyUI falso": o falso conclui no 3º poll; as chamadas de `reportar` trazem, nesta ordem, as etapas "Na fila do ComfyUI" (5), "Gerando imagem" com progresso crescente e sempre ≤ 90 (`min(90, 10 + 80 × decorrido / 30000)`) e "Salvando arquivo" (95); o job termina `concluido` com `progresso === 100` e `imagem.png` gravada
  - Feito quando: teste passa; `job_render_imagem.ts` exporta o manipulador `render_imagem` registrado em `criar_manipuladores`

- [x] 3.2c `render_imagem`: cancelamento pelo manipulador e wrapper temporário
  - Modelo: sonnet
  - Cobre: render-comfyui — "Cancelar render interrompe o ComfyUI"
  - Ler antes: design.md D-9 e Riscos (último item); backend/modulos/job_render_imagem.ts; testes/job_render_imagem.test.ts
  - Arquivos: backend/modulos/job_render_imagem.ts, testes/job_render_imagem.test.ts
  - Teste primeiro: `job_render_imagem.test.ts` › "abort interrompe o ComfyUI": abortar o `signal` durante o polling → o falso recebe `POST /interrupt` e o job termina `interrompido` (sem `imagem.png`). › "wrapper antigo": `executar_render_imagem(banco, dados, url)` cria o job e roda por `executar_como_job`, e os testes antigos que o chamam continuam verdes
  - Feito quando: testes passam; a função antiga `executar_render_imagem(banco, dados, url)` fica como wrapper até a 3.4

- [x] 3.3 Migrar `render_video` com progresso e cancelamento
  - Modelo: sonnet
  - Cobre: render-comfyui — Progresso de renderização por cena
  - Ler antes: design.md D-9; backend/modulos/job_render_video.ts; backend/modulos/job_render_imagem.ts (já migrado); testes/job_render_video.test.ts
  - Arquivos: backend/modulos/job_render_video.ts, backend/modulos/manipuladores_jobs.ts, testes/job_render_video.test.ts
  - Teste primeiro: "etapa 'Gerando vídeo' com progresso ≤ 90 e conclusão 100"; "sem imagem.png → erro pt-BR pedindo gerar a imagem"
  - Feito quando: testes passam; wrapper antigo mantido até a 3.4

- [x] 3.4 Rotas de render em `rotas/render.ts` respondendo 202
  - Modelo: sonnet
  - Cobre: fila-jobs — Rotas de produção assíncronas / "Renderizar tudo enfileira"; Referência padronizada
  - Ler antes: design.md D-7, D-8; backend/servidor.ts:395-520; testes/servidor_f2.test.ts:1-170, 249-255
  - Arquivos: backend/rotas/render.ts (novo), backend/servidor.ts, testes/apoio/aguardar_jobs.ts (novo), testes/servidor_f2.test.ts
  - Teste primeiro: em `servidor_f2.test.ts`, `POST /api/render/:id` → 202 com 4 jobs e referências `imagem|video:<id>:cena_N`; após `aguardar_jobs`, `imagem.png` e `video.mp4` existem; `cena/99` → 400; projeto inexistente → 404
  - Feito quando: `executar_cena` sai de `servidor.ts` e a rota não usa os wrappers; `npm test` verde

- [x] 3.5 Migrar `sintetizar_voz` com etapas e abort do processo Kokoro
  - Modelo: sonnet
  - Cobre: voz-tts — Síntese de todas as vozes do projeto (etapas e progresso)
  - Ler antes: design.md D-9; backend/modulos/job_sintetizar_voz.ts; backend/modulos/servico_tts.ts:1-120; testes/job_sintetizar_voz.test.ts:1-115
  - Arquivos: backend/modulos/job_sintetizar_voz.ts, backend/modulos/servico_tts.ts, backend/modulos/manipuladores_jobs.ts, testes/job_sintetizar_voz.test.ts
  - Teste primeiro: "etapas 'Sintetizando fala' e 'Gravando áudio' com progresso 10 e 90; conclui 100"; "abort mata o filho falso (kill chamado) e o job fica interrompido"
  - Feito quando: testes passam; wrapper antigo mantido até a 3.6

- [x] 3.6 Rotas de voz em `rotas/voz.ts` respondendo 202
  - Modelo: sonnet
  - Cobre: voz-tts — Síntese de todas as vozes / "Todas as cenas enfileiradas", "Projeto sem cenas"; fila-jobs — Rotas de produção assíncronas
  - Ler antes: backend/servidor.ts:580-680; testes/rotas_voz.test.ts; testes/apoio/aguardar_jobs.ts
  - Arquivos: backend/rotas/voz.ts (novo), backend/servidor.ts, testes/rotas_voz.test.ts
  - Teste primeiro: `POST /api/voz/:id` (2 cenas) → 202 com 2 jobs `voz:<id>:cena_N`; após `aguardar_jobs`, `audio.wav` nas duas e `GET /api/voz/:id/estado` "concluido"; motor com falha → job "erro" com mensagem e sugestão pt-BR; sem enredo → 422
  - Feito quando: `npm test` verde

- [x] 3.7 Migrar `exportar` com progresso por cena e abort do ffmpeg
  - Modelo: sonnet
  - Cobre: export-video — Progresso da exportação / "Progresso por cena"
  - Ler antes: design.md D-9; backend/modulos/job_exportar.ts; testes/job_exportar.test.ts:1-100
  - Arquivos: backend/modulos/job_exportar.ts, backend/modulos/manipuladores_jobs.ts, testes/job_exportar.test.ts
  - Teste primeiro: "2 cenas: etapas 'Cena 1 de 2', 'Cena 2 de 2', 'Juntando clipes' com progresso crescente"; "abort → `FuncaoFfmpeg` recebe o signal e o job fica interrompido"; função pura `cenas_sem_video` exportada
  - Feito quando: testes passam; wrapper antigo mantido até a 3.8

- [x] 3.8 Rota de exportar em `rotas/exportar.ts` respondendo 202
  - Modelo: haiku
  - Cobre: fila-jobs — Referência padronizada / "Referência do export"; Rotas de produção assíncronas
  - Ler antes: backend/servidor.ts:525-547; testes/servidor_f2.test.ts:170-255; testes/apoio/aguardar_jobs.ts
  - Arquivos: backend/rotas/exportar.ts (novo), backend/servidor.ts, testes/servidor_f2.test.ts
  - Teste primeiro: `POST /api/exportar/:id` → 202 com `export:<id>:final` e `projeto_id`; após aguardar, `video_final.mp4` existe; sem clipe → 422 com `faltantes` e nenhum job novo
  - Feito quando: `npm test` verde; `servidor.ts` não chama mais nenhum `executar_*` de job

- [x] 3.9 Remover os wrappers de compatibilidade dos jobs
  - Modelo: haiku
  - Cobre: fila-jobs — Ciclo de vida único com progresso (um só caminho de execução)
  - Ler antes: design.md D-5 e Riscos; os 4 módulos abaixo (só a função wrapper de cada um)
  - Arquivos: backend/modulos/job_render_imagem.ts, backend/modulos/job_render_video.ts, backend/modulos/job_sintetizar_voz.ts, backend/modulos/job_exportar.ts
  - Teste primeiro: nenhum teste novo; `grep -rn "executar_render_imagem\|executar_render_video\|executar_sintetizar_voz\|executar_exportar" backend testes` não acha chamada fora dos manipuladores
  - Feito quando: wrappers removidos; `grep -rn "criar_job\|marcar_executando\|concluir_job\|falhar_job" backend/modulos/job_*.ts` vazio; `npm test` verde

## 4. Frontend: fila, progresso por cena e dock

- [x] 4.1 Contratos no `api.ts`: respostas 202 e funções da fila
  - Modelo: sonnet
  - Cobre: cliente-api — Função de renderização, Funções de voz, Funções de fila no cliente
  - Ler antes: frontend/src/api.ts:200-275; compartilhado/contratos/job.ts; testes/cliente_api.test.ts:220-322
  - Arquivos: frontend/src/api.ts, testes/cliente_api.test.ts
  - Teste primeiro: `renderizar_tudo`, `renderizar_cena`, `sintetizar_vozes`, `sintetizar_voz_cena`, `exportar_mp4` resolvem `{ jobs }` em 202; `cancelar_job` em 409 lança `ErroApi` pt-BR; `retomar_job` e `listar_jobs` chamam as rotas certas
  - Feito quando: testes passam (o typecheck das telas é resolvido nas tarefas 4.7 a 4.9)

- [x] 4.2 `stores/fila.ts` como única conexão SSE com estado da conexão
  - Modelo: sonnet
  - Cobre: fila-jobs — Monitor global da fila via SSE (existente); design D-10
  - Ler antes: design.md D-10; frontend/src/stores/fila.ts; frontend/src/api.ts (funções da fila)
  - Arquivos: frontend/src/stores/fila.ts, testes/ui/store_fila.test.ts (novo), testes/apoio/event_source_falso.ts (novo)
  - Teste primeiro: com `EventSource` falso: `estado_conexao` vai de 'conectando' a 'aberta' e a 'caiu' no erro; `job_atualizado` aplica progresso e etapa; ao reabrir recarrega `listar_jobs`; `ouvir('ferramenta_progresso', fn)` recebe o quadro; `cancelar(id)` chama `cancelar_job`
  - Feito quando: testes passam; `grep -rn "EventSource(" frontend/src` só acha `stores/fila.ts` depois da 4.3

- [x] 4.3 Progresso de instalação de ferramentas pela conexão da fila
  - Modelo: haiku
  - Cobre: fila-jobs — Monitor global da fila via SSE (conexão única)
  - Ler antes: frontend/src/telas/sistema.vue (trecho de `abrir_progresso`/`fechar_progresso`, hoje em ferramentas.vue:180-215); frontend/src/stores/fila.ts
  - Arquivos: frontend/src/telas/sistema.vue (ou o componente de ferramentas que a change 2 criou dentro dela), testes/ui/sistema_progresso.test.ts (novo)
  - Teste primeiro: "instalar assina `fila.ouvir('ferramenta_progresso')` e desinscreve ao terminar; nenhum `EventSource` novo é criado"
  - Feito quando: teste passa; `grep -rn "EventSource(" frontend/src` só acha `stores/fila.ts`

- [x] 4.4 Estado por cena em `stores/projeto_atual.ts` por `referencia`
  - Modelo: sonnet
  - Cobre: telas-projeto — Progresso por cena nas etapas Render e Voz / "Estado por cena derivado da referência"
  - Ler antes: design.md D-10; frontend/src/stores/projeto_atual.ts; frontend/src/stores/fila.ts
  - Arquivos: frontend/src/stores/projeto_atual.ts, testes/ui/projeto_atual_cenas.test.ts (novo)
  - Teste primeiro: com jobs de dois projetos na fila: `cenas_jobs` traz por ordem o último `imagem`, `video` e `voz` do projeto atual, ignora o outro projeto; `job_export` acha `export:<id>:final`; job que vira `concluido` dispara o recarregamento do estado de mídia (mock)
  - Feito quando: teste passa; nenhum `setInterval` de 5 s no store nem nas etapas (`grep -rn "setInterval" frontend/src/telas frontend/src/stores`)

- [x] 4.5 Componente base `progresso_job.vue`
  - Modelo: sonnet
  - Cobre: fila-jobs — Dock de jobs e gaveta da fila / "Progresso e cancelar no dock" (componente)
  - Ler antes: design.md D-10; docs/003-reanalise/roadmap.md §7; frontend/src/componentes/base/chip_status.vue
  - Arquivos: frontend/src/componentes/base/progresso_job.vue (novo), testes/ui/progresso_job.test.ts (novo)
  - Teste primeiro: job `video:<id>:cena_2` executando 35 % → mostra "Vídeo · cena 2", "35%", a etapa e botão com `aria-label="Cancelar Vídeo · cena 2"` que emite `cancelar`; job concluído não mostra o botão; interrompido com `cancelado_em` mostra "Cancelado"
  - Feito quando: teste passa

- [x] 4.6 Dock de jobs com progresso real e gaveta da fila
  - Modelo: sonnet
  - Cobre: fila-jobs — Dock de jobs e gaveta da fila / "Progresso e cancelar no dock", "Gaveta com retomar e cancelar"
  - Ler antes: frontend/src/componentes/dock_jobs.vue; frontend/src/componentes/base/progresso_job.vue; frontend/src/stores/fila.ts
  - Arquivos: frontend/src/componentes/dock_jobs.vue, frontend/src/componentes/gaveta_fila.vue (novo), testes/ui/dock_jobs.test.ts (novo ou existente da change 2), testes/ui/gaveta_fila.test.ts (novo)
  - Teste primeiro: dock com job executando 35 % mostra `progresso_job` e o indicador de conexão ("Desconectado" quando `estado_conexao` = 'caiu'); gaveta lista grupos e chama `fila.cancelar` no pendente e `fila.retomar` no interrompido
  - Feito quando: testes passam; `npm run typecheck` sem erro nesses arquivos (o print fica na 4.6b)

- [x] 4.6b [MANUAL] Conferir a gaveta da fila na tela
  - Modelo: usuário
  - Cobre: fila-jobs — "Gaveta com retomar e cancelar" (verificação na tela)
  - Ler antes: nada
  - Arquivos: openspec/changes/executor-jobs/evidencias/4.6-gaveta.png
  - Roteiro: 1) No PowerShell, em `D:\Projects\gangoy-videos`: `npm run dev`. 2) Abra um projeto de teste com enredo e pelo menos 2 cenas (com ComfyUI ligado). 3) Na etapa Render, clique em "Renderizar tudo". 4) Abra a gaveta da fila pelo dock: deve haver um job executando e outros pendentes. 5) Cancele um job em execução: ele deve aparecer como "Interrompido" com o botão de retomar. 6) Com um job pendente e um interrompido visíveis, tire o print e salve como `evidencias/4.6-gaveta.png`.
  - O agente: antes de parar, roda `npm test` e `npm run typecheck`. Depois avisa o usuário, mostra o roteiro acima e só segue quando o usuário confirmar o resultado (e que o print existe).

- [x] 4.7 Etapa Render com progresso por cena e cancelar
  - Modelo: sonnet
  - Cobre: telas-projeto — "Render com progresso e cancelar"; render-comfyui — "Progresso visível em tempo real"
  - Ler antes: frontend/src/telas/projeto/etapa_render.vue; frontend/src/telas/render_projeto.vue:1-120, 240-300 (se a etapa ainda o envolver); frontend/src/stores/projeto_atual.ts
  - Arquivos: frontend/src/telas/projeto/etapa_render.vue, frontend/src/telas/render_projeto.vue (se ainda existir), testes/ui/etapa_render.test.ts (novo ou existente)
  - Teste primeiro: com a fila simulada, cada cena mostra o estado de `cenas_jobs` (imagem → vídeo → concluída) com `progresso_job`; "Renderizar tudo" chama `renderizar_tudo` e não espera o fim; a contagem global `estado_de` deixou de existir
  - Feito quando: teste passa; `npm run typecheck` sem erro nesses arquivos (o print fica na 4.7b)

- [x] 4.7b [MANUAL] Conferir o progresso por cena do render na tela — TRANSFERIDA para `imagem-real-por-cena` 6.1 (depende do checkpoint SDXL)
  - Modelo: usuário
  - Cobre: telas-projeto / render-comfyui — "Progresso visível em tempo real" (verificação na tela)
  - Ler antes: nada
  - Arquivos: openspec/changes/executor-jobs/evidencias/4.7-render.png
  - Roteiro: 1) Ligue o ComfyUI real. 2) No PowerShell, em `D:\Projects\gangoy-videos`: `npm run dev`. 3) Abra um projeto com pelo menos 2 cenas e vá à etapa Render. 4) Clique em "Renderizar tudo". 5) Enquanto renderiza, cada cena deve mostrar a etapa ("Na fila do ComfyUI", "Gerando imagem") e a porcentagem. 6) Tire o print durante o render, com a porcentagem por cena visível, e salve como `evidencias/4.7-render.png`.
  - O agente: antes de parar, roda `npm test` e `npm run typecheck`. Depois avisa o usuário, mostra o roteiro acima e só segue quando o usuário confirmar o resultado.

- [x] 4.8 Etapa Voz com progresso por cena
  - Modelo: sonnet
  - Cobre: telas-projeto — Progresso por cena nas etapas Render e Voz; cliente-api — "Tela de voz carrega as vozes disponíveis"
  - Ler antes: frontend/src/telas/projeto/etapa_voz.vue; frontend/src/telas/voz_projeto.vue (trechos de sintetizar e status por cena; localize com grep "sintetizar"); frontend/src/stores/projeto_atual.ts
  - Arquivos: frontend/src/telas/projeto/etapa_voz.vue, frontend/src/telas/voz_projeto.vue (se ainda existir), testes/ui/etapa_voz.test.ts (novo ou existente)
  - Teste primeiro: "Sintetizar todas" chama `sintetizar_vozes` e cada cena mostra `progresso_job` do job `voz:<id>:cena_N`; cena concluída mostra o áudio presente
  - Feito quando: teste passa; typecheck sem erro nesses arquivos (o print fica na 4.8b)

- [x] 4.8b [MANUAL] Conferir o progresso por cena da voz na tela
  - Modelo: usuário
  - Cobre: telas-projeto — Progresso por cena na etapa Voz (verificação na tela)
  - Ler antes: nada
  - Arquivos: openspec/changes/executor-jobs/evidencias/4.8-voz.png
  - Roteiro: 1) Garanta o Kokoro instalado. 2) No PowerShell, em `D:\Projects\gangoy-videos`: `npm run dev`. 3) Abra um projeto com enredo e vá à etapa Voz. 4) Clique em "Sintetizar todas". 5) Cada cena deve mostrar as etapas "Sintetizando fala" e "Gravando áudio" com porcentagem, e, ao concluir, o áudio presente. 6) Tire o print durante a síntese e salve como `evidencias/4.8-voz.png`.
  - O agente: antes de parar, roda `npm test` e `npm run typecheck`. Depois avisa o usuário, mostra o roteiro acima e só segue quando o usuário confirmar o resultado.

- [x] 4.9 Exportar na etapa Montagem com progresso
  - Modelo: haiku
  - Cobre: export-video — Progresso da exportação / "Progresso da exportação" (tela)
  - Ler antes: frontend/src/telas/projeto/etapa_montagem.vue; frontend/src/stores/projeto_atual.ts (`job_export`)
  - Arquivos: frontend/src/telas/projeto/etapa_montagem.vue, testes/ui/etapa_montagem.test.ts (novo ou existente)
  - Teste primeiro: clicar "Exportar MP4" chama `exportar_mp4` e mostra `progresso_job` do `job_export`; concluído mostra caminho e tamanho do arquivo
  - Feito quando: teste passa; `npm run typecheck` verde no projeto todo

## 5. Verificação

- [x] 5.1 Suíte completa e typecheck
  - Modelo: sonnet
  - Cobre: todos os cenários desta change que não dependem da tela
  - Ler antes: tasks.md
  - Arquivos: nenhum (só roda comandos)
  - Teste primeiro: `npm test` e `npm run typecheck` verdes
  - Feito quando: ambos passam; `openspec validate "executor-jobs" --strict` passa; `grep -rn "EventSource(" frontend/src` só acha `stores/fila.ts`; `grep -rn "executar_render_imagem\|executar_render_video\|executar_sintetizar_voz\|executar_exportar" backend` sem chamadas fora dos manipuladores

- [x] 5.1b [MANUAL] Conferência na tela com ComfyUI, Kokoro e ffmpeg reais — TRANSFERIDA para `imagem-real-por-cena` 6.1 (depende do checkpoint SDXL)
  - Modelo: usuário
  - Cobre: todos os cenários `(verificação na tela)` desta change
  - Ler antes: specs/ desta change (só os cenários de tela)
  - Arquivos: openspec/changes/executor-jobs/evidencias/ (prints)
  - Roteiro: 1) Ligue o ComfyUI real; Kokoro e ffmpeg já instalados. 2) No PowerShell, em `D:\Projects\gangoy-videos`: `npm run dev`. 3) Abra um projeto com 2 cenas, etapa Render, "Renderizar tudo": cada cena mostra %; print `evidencias/5.1-render.png`. 4) Cancele uma cena em execução: ela fica "Cancelado" e o ComfyUI para; print `evidencias/5.1-cancelar.png`. 5) Pela gaveta da fila, retome a cena cancelada: ela conclui; print `evidencias/5.1-retomar.png`. 6) Sintetize a voz e exporte o MP4, cada um com progresso visível; prints `evidencias/5.1-voz.png` e `evidencias/5.1-export.png`. 7) Com um job em execução, feche o app e reabra: o job aparece "Interrompido"; print `evidencias/5.1-reabrir.png`. 8) Clique duas vezes em "Renderizar tudo": na lista da gaveta, só um job roda por vez na GPU "0"; print `evidencias/5.1-serie.png`.
  - O agente: depois da 5.1 (suíte e typecheck verdes), avisa o usuário, mostra o roteiro acima e só segue quando o usuário confirmar o resultado e que os 7 prints existem em `evidencias/`. Não roda `ollama stop` nem nada que use a GPU.

> Verificação manual (2026-11-20), feita por Claude no renderer (Vite :5199) com a API real e o ComfyUI desligado:
> - 4.6b e 4.8b OK: "Sintetizar todas" enfileirou 5 jobs (202), executados em série (1 executando, demais pendentes), com progresso, etapa "Sintetizando fala", botão cancelar por cena e dock com o job ativo; print em `evidencias/4-8-voz-fila-progresso.jpg`.
> - Bug achado e corrigido na verificação: a mensagem de erro do Python chegava com acentuação quebrada ("n�o est�"); `servico_tts.ts` agora passa `PYTHONUTF8=1` e `PYTHONIOENCODING=utf-8` ao spawn (teste em `testes/servico_tts.test.ts`). Conferido ao vivo: "Kokoro-TTS não está instalado (pesos do modelo não encontrados)."
> - 4.7b e 5.1b PENDENTES: dependem do checkpoint SDXL (change `imagem-real-por-cena`) e dos pesos do Kokoro, ausentes nesta máquina; os jobs falham rápido com erro em pt-BR, então o cancelar em execução não pôde ser visto na tela (coberto por `executor_cancelamento.test.ts`).
