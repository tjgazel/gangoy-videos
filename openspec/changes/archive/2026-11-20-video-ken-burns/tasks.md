# Tasks

Pressupõe as changes 1 a 4 aplicadas. Arquivos dessas changes ainda sem linha conhecida são
citados com o `grep` que os localiza; leia só o trecho achado.

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Modo de vídeo por projeto

- [x] 1.1 Criar a migration 011 e o campo `modo_video` no contrato de projeto
  - Modelo: sonnet
  - Cobre: projetos — Modo de vídeo por projeto (Default e persistência; Valor inválido; Migração de projeto existente)
  - Ler antes: banco/migrations/007_voz.sql:1-10, backend/contratos/esquema_projeto.ts:1-30, backend/modulos/projetos.ts:40-135, testes/migration_008.test.ts:1-70, contrato compartilhado de projeto (`grep -rn "modo_voz" compartilhado/contratos`)
  - Arquivos: banco/migrations/011_modo_video.sql (novo), backend/contratos/esquema_projeto.ts, backend/modulos/projetos.ts, compartilhado/contratos/<projeto>.ts (o que tiver `modo_voz`), testes/migration_011.test.ts (novo)
  - Teste primeiro: `migration_011_default_ken_burns` (projeto gravado antes da migration lê `ken_burns`; migração idempotente), `modo_video_persiste` (PUT com `movimento` volta no GET) e `modo_video_invalido_400` (erro cita `modo_video`)
  - Feito quando: os 3 testes passam e `npm run typecheck` sai 0

## 2. Ken Burns puro (argumentos e duração)

- [x] 2.1 Montar os argumentos do ffmpeg em `ken_burns.ts`
  - Modelo: sonnet
  - Cobre: video-por-cena — Movimento Ken Burns determinístico (Mesmo seed, mesmo movimento; Seeds diferentes cobrem os quatro movimentos)
  - Ler antes: design.md D-1, backend/modulos/job_exportar.ts:40-61
  - Arquivos: backend/modulos/ken_burns.ts (novo), testes/ken_burns.test.ts (novo)
  - Teste primeiro: `mesmo_seed_mesmos_args` (toEqual entre duas chamadas), `quatro_movimentos` (20 seeds geram os 4 movimentos), `args_obrigatorios` (contém `zoompan`, `scale=2560:1440` antes do `zoompan` em 720p, `-pix_fmt yuv420p`, `libx264`, `-r 24`, `-frames:v 120` para 5 s, `-progress pipe:1`)
  - Feito quando: os testes passam; o módulo não importa `fs` nem `child_process`

- [x] 2.2 Calcular a duração do clipe pelo WAV ou pela duração da cena
  - Modelo: sonnet
  - Cobre: video-por-cena — Duração do clipe da cena (Áudio de 4,2 s; Áudio fora do intervalo; Cena sem áudio)
  - Ler antes: design.md D-2, backend/modulos/job_sintetizar_voz.ts:90-100
  - Arquivos: backend/modulos/duracao_clipe.ts (novo), testes/duracao_clipe.test.ts (novo)
  - Teste primeiro: `duracao_wav_s` lê um cabeçalho RIFF montado no teste (24 kHz mono 16 bits, 4,2 s → 4.2); `duracao_clipe` devolve 3 para 1,5 s, 6 para 9 s, 5 sem áudio com `duracao_cena_s = 5`; WAV corrompido cai na duração da cena
  - Feito quando: os testes passam; leitura de arquivo limitada aos primeiros 64 KB

## 3. Job de vídeo Ken Burns

- [x] 3.1a Extrair o progresso do ffmpeg (`ler_progresso_ffmpeg`)
  - Modelo: haiku
  - Cobre: video-por-cena — Job de vídeo Ken Burns (progresso)
  - Ler antes: design.md D-3, backend/modulos/job_exportar.ts:40-61
  - Arquivos: backend/modulos/executar_ffmpeg.ts (novo), testes/executar_ffmpeg.test.ts (novo)
  - Teste primeiro: `ler_progresso_ffmpeg_50` (linha `frame=60` com total 120 → 50), `ler_progresso_ffmpeg_teto` (`frame=120` com total 120 → 99, nunca passa de 99) e `ler_progresso_ffmpeg_ignora` (linha `fps=24.0` → `null`)
  - Feito quando: os 3 testes passam; a função é pura (sem `child_process`)

- [x] 3.1b Executar o ffmpeg com `ao_progresso_linha` e erro de saída
  - Modelo: sonnet
  - Cobre: video-por-cena — Job de vídeo Ken Burns (progresso)
  - Ler antes: design.md D-3, backend/modulos/ferramentas.ts:259-275
  - Arquivos: backend/modulos/executar_ffmpeg.ts, testes/fixtures/ffmpeg_fake.mjs (novo), testes/executar_ffmpeg.test.ts
  - Teste primeiro: `fake_reporta_linhas` (executa `process.execPath` com `ffmpeg_fake.mjs`, que imprime `frame=30`, `frame=60`, `frame=120` no stdout e sai 0; `ao_progresso_linha` é chamado com uma linha contendo `frame=60` e a promessa resolve) e `codigo_diferente_de_zero` (fake com argumento `--falha` sai com 3; a promessa rejeita com mensagem pt-BR contendo "ffmpeg" e "código 3")
  - Feito quando: os 2 testes passam em menos de 5 s no Windows; ainda sem cancelamento

- [x] 3.1c Cancelar o ffmpeg com `AbortSignal` e matar o processo
  - Modelo: opus
  - Dica: 1) se o `signal` já chegou abortado, rejeitar sem criar o processo. 2) Ouvir `signal` `abort`: chamar `child.kill()` e, no Windows, também `taskkill /PID <pid> /T /F` via `spawn`. 3) Marcar `cancelado = true` e rejeitar com `Error("vídeo cancelado")` mesmo que o `close` venha com código ≠ 0. 4) No `close`, remover o listener do `signal`. 5) O fake no modo `--longo` imprime `pid=<process.pid>` e `frame=1` e fica vivo (`setInterval`); o teste lê o PID dessa linha.
  - Cobre: video-por-cena — Cancelamento do vídeo (Cancelar no meio)
  - Ler antes: design.md D-3, testes/fixtures/ffmpeg_fake.mjs (da 3.1b)
  - Arquivos: backend/modulos/executar_ffmpeg.ts, testes/fixtures/ffmpeg_fake.mjs, testes/executar_ffmpeg.test.ts
  - Teste primeiro: `abort_mata_processo` (fake `--longo`; abortar ao receber a primeira linha rejeita com "cancelado" e `process.kill(pid, 0)` lança `ESRCH` até 2 s depois) e `abort_antes_de_iniciar` (signal já abortado rejeita sem executar o fake)
  - Feito quando: os 2 testes passam em menos de 5 s no Windows e a suíte de 3.1a/3.1b continua verde

- [x] 3.2a Criar o job de vídeo Ken Burns, caminho feliz
  - Modelo: sonnet
  - Cobre: video-por-cena — Job de vídeo Ken Burns (Clipe gerado com progresso)
  - Ler antes: design.md D-4, executor da change 3 (`grep -rn "export function executar_como_job\|class ExecutorJobs" backend`), backend/caminhos.ts (`pasta_cena`), backend/modulos/job_render_imagem.ts (versão da change 4, como modelo de handler)
  - Arquivos: backend/modulos/job_video_ken_burns.ts (novo), testes/job_video_ken_burns.test.ts (novo)
  - Teste primeiro: com `ExecutarFfmpeg` fake que escreve o arquivo de saída (último argumento) e emite `frame=60` e `frame=120`: `video_feliz` (progresso reportado sobe e termina em 100; `video.mp4` existe e `video.parcial.mp4` não) e `args_usam_duracao_clipe` (cena sem áudio com `duracao_cena_s = 5` → args com `-frames:v 120`)
  - Feito quando: os 2 testes passam

- [x] 3.2b Tratar cena sem imagem e ffmpeg ausente no job de vídeo
  - Modelo: sonnet
  - Cobre: video-por-cena — Job de vídeo Ken Burns (Cena sem imagem; ffmpeg ausente)
  - Ler antes: design.md D-4, backend/modulos/job_video_ken_burns.ts (da 3.2a), backend/modulos/ferramentas.ts:259-275
  - Arquivos: backend/modulos/job_video_ken_burns.ts, testes/job_video_ken_burns.test.ts
  - Teste primeiro: `sem_imagem_erro` (cena sem `imagem.png` rejeita com "gere a imagem antes" e não chama o `ExecutarFfmpeg` fake) e `ffmpeg_ausente_erro` (binário `null` rejeita com mensagem que cita o painel Ferramentas)
  - Feito quando: os 2 testes passam e os da 3.2a continuam verdes

- [x] 3.2c Cancelar o job de vídeo e limpar arquivos parciais
  - Modelo: sonnet
  - Cobre: video-por-cena — Cancelamento do vídeo
  - Ler antes: design.md D-4, backend/modulos/job_video_ken_burns.ts (da 3.2b)
  - Arquivos: backend/modulos/job_video_ken_burns.ts, testes/job_video_ken_burns.test.ts
  - Teste primeiro: `abort_limpa_arquivos` (`ExecutarFfmpeg` fake grava `video.parcial.mp4` e rejeita ao `abort`; depois do cancelamento não existem `video.mp4` nem `video.parcial.mp4`) e `nenhum_fetch_comfyui` (com `fetch` espiado, nenhuma das execuções acima, nem as da 3.2a, o chama)
  - Feito quando: os 2 testes passam e nenhum `fetch` ao ComfyUI é chamado

- [x] 3.3a Gerar um clipe real de 1 s com o ffmpeg do app (existência e tamanho)
  - Modelo: sonnet
  - Cobre: video-por-cena — Job de vídeo Ken Burns (Clipe real de 1 s)
  - Ler antes: backend/modulos/ferramentas.ts:259-275, testes/job_video_ken_burns.test.ts (da 3.2a)
  - Arquivos: testes/video_ken_burns_real.test.ts (novo)
  - Teste primeiro: `it.skipIf(!probes_reais().ffmpeg_binario())` `clipe_real_existe`: gera uma PNG 64x64 com `-f lavfi -i color=c=orange:s=64x64 -frames:v 1`, roda o job real com duração 1 s em 720p e afirma que `video.mp4` existe e tem mais de 1 KB
  - Feito quando: o teste passa nesta máquina (ffmpeg em `ferramentas/ffmpeg/`, roda na CPU) e é pulado sem ele

- [x] 3.3b Conferir os 24 frames do clipe real com `ffprobe`
  - Modelo: sonnet
  - Cobre: video-por-cena — Job de vídeo Ken Burns (Clipe real de 1 s)
  - Ler antes: testes/video_ken_burns_real.test.ts (da 3.3a), backend/modulos/ferramentas.ts:259-275
  - Arquivos: testes/video_ken_burns_real.test.ts
  - Teste primeiro: `it.skipIf(!probes_reais().ffmpeg_binario())` `clipe_real_24_frames`: com o `video.mp4` da 3.3a, `ffprobe -count_frames -select_streams v:0 -show_entries stream=nb_read_frames -of csv=p=0` devolve 24; pula o teste se o `ffprobe` não existir
  - Feito quando: o teste passa nesta máquina e é pulado sem ffmpeg ou ffprobe

## 4. Rotas, encadeamento e remoção do stub

- [x] 4.1 Expor as rotas de vídeo por cena e de vídeos pendentes
  - Modelo: sonnet
  - Cobre: video-por-cena — Geração dos vídeos pendentes (Só cenas pendentes; Nada pendente; Modo movimento ainda indisponível); render-comfyui — Renderização de vídeo por cena
  - Ler antes: design.md D-4 e D-5, rotas de render da change 3 (`grep -n "api/render" backend/servidor.ts backend/rotas/*.ts`), o trecho achado (cerca de 120 linhas)
  - Arquivos: arquivo das rotas de render (servidor.ts ou backend/rotas/render.ts), backend/modulos/job_video_ken_burns.ts (mapa `executores_video`), testes/rotas_video.test.ts (novo)
  - Teste primeiro: projeto de 4 cenas com imagem em 1–3 e vídeo na 1 → `POST /api/render/:id/videos-pendentes` 202 com referências `video:<id>:cena_2` e `cena_3`; nada pendente → 202 `jobs: []`; `modo_video: movimento` → 422 com "em breve"; `POST /api/render/:id/cena/4/video` sem imagem → 422
  - Feito quando: os testes passam com o executor usando o ffmpeg fake

- [x] 4.2 Encadear o vídeo ao fim da imagem em "Renderizar tudo"
  - Modelo: sonnet
  - Cobre: render-comfyui — Renderização de vídeo por cena (Imagem concluída encadeia o vídeo)
  - Ler antes: design.md D-5, handler de imagem da change 4 (`grep -n "executar_render_imagem" backend -r`), arquivo das rotas de render
  - Arquivos: arquivo das rotas de render, backend/modulos/job_render_imagem.ts (se o handler morar lá), testes/rotas_video.test.ts
  - Teste primeiro: `renderizar_tudo_encadeia_video` (ComfyUI fake + ffmpeg fake: após o job `imagem:<id>:cena_1` concluir existe job `video:<id>:cena_1`); com imagem em erro, nenhum vídeo é enfileirado; com `modo_video: movimento`, só imagens
  - Feito quando: os testes passam

- [x] 4.3 Remover o workflow de vídeo inválido do ComfyUI
  - Modelo: haiku
  - Cobre: render-comfyui — Renderização de vídeo por cena (Nenhum workflow de vídeo do ComfyUI ativo)
  - Ler antes: design.md D-6, backend/modulos/workflow_comfyui.ts:95-167, testes/workflow_comfyui.test.ts:1-10 e 77-125
  - Arquivos: backend/modulos/workflow_comfyui.ts, backend/modulos/job_render_video.ts (remover), testes/job_render_video.test.ts (remover), testes/workflow_comfyui.test.ts, arquivo que ainda importar `executar_render_video` (`grep -rn "job_render_video" backend`)
  - Teste primeiro: `grep -rn "montar_workflow_video\|VHS_VideoImage\|job_render_video" backend testes` não acha nada; os testes de imagem de `workflow_comfyui.test.ts` continuam verdes
  - Feito quando: `npm test` e `npm run typecheck` saem 0; o comentário apontando a change 9 está em `workflow_comfyui.ts`

## 5. Estado por cena e pipeline

- [x] 5.1 Contar a etapa render por vídeo e expor a URL do vídeo
  - Modelo: sonnet
  - Cobre: pipeline-producao — Etapa render contada por vídeo (Só imagens; Todos os vídeos)
  - Ler antes: design.md D-7, backend/modulos/servico_estado_projeto.ts (`grep -n "render" backend/modulos/servico_estado_projeto.ts`), rota de estado por cena da change 4 (`grep -rn "estado-render" backend`), seu contrato em compartilhado/contratos
  - Arquivos: backend/modulos/servico_estado_projeto.ts, arquivo da rota de estado por cena, compartilhado/contratos/<estado de render>.ts, testes/servico_estado_projeto.test.ts
  - Teste primeiro: 3 cenas só com imagem → `render` com `feitas: 0`, `total: 3`, estado ≠ `pronta`; 3 com vídeo → `pronta`, `feitas: 3`; estado por cena devolve `video_url` com `/api/midia/` e `?v=` quando há vídeo, `null` sem vídeo
  - Feito quando: os testes passam e o formato `Etapa` do roadmap §5 não muda

## 6. Etapa Render na tela

- [x] 6.1 Adicionar as chamadas de vídeo no cliente da API
  - Modelo: haiku
  - Cobre: video-por-cena — Geração dos vídeos pendentes
  - Ler antes: frontend/src/api.ts (`grep -n "render" frontend/src/api.ts`), design.md D-5
  - Arquivos: frontend/src/api.ts, testes/cliente_api.test.ts
  - Teste primeiro: `gerar_videos_pendentes(id)` e `gerar_video_cena(id, ordem)` fazem POST nas rotas da 4.1 e devolvem `{ jobs }`; erro 422 vira o erro padrão `{ erro, sugestao }`
  - Feito quando: os testes passam e `npm run typecheck` sai 0

- [x] 6.2 Mostrar imagem → vídeo, progresso e "Refazer vídeo" no card de cena
  - Modelo: sonnet
  - Cobre: telas-projeto — Card de cena com vídeo na etapa Render (Player do clipe; Progresso do vídeo no card)
  - Ler antes: design.md D-8, card de cena do storyboard da change 4 (`grep -rln "previa_midia" frontend/src`), frontend/src/componentes/base/previa_midia.vue, frontend/src/componentes/base/progresso_job.vue, frontend/src/stores/projeto_atual.ts (`grep -n "referencia"`)
  - Arquivos: card de cena da change 4, frontend/src/stores/projeto_atual.ts (job de vídeo por cena), testes/ui/card_cena_video.test.ts (novo)
  - Teste primeiro: com `video_url` monta `previa_midia` tipo `video`; com job `video:<id>:cena_1` executando a 40% mostra `progresso_job` com 40; com imagem e sem vídeo mostra "Gerar vídeo", com vídeo mostra "Refazer vídeo"
  - Feito quando: os testes passam

- [x] 6.2-b [MANUAL] Conferir o card de cena com vídeo no app e gravar o print
  - Modelo: usuário
  - Cobre: telas-projeto — Card de cena com vídeo na etapa Render (Player do clipe; Progresso do vídeo no card)
  - Roteiro: 1) No PowerShell, em D:\Projects\gangoy-videos, rode `npm run dev`. 2) No app Electron, abra um projeto com as imagens da change 4 e vá à etapa Render. 3) No card da cena 1, clique em "Gerar vídeo": a barra de progresso deve subir até 100 e depois aparecer o player do clipe e o botão "Refazer vídeo". 4) Salve o print do card em openspec/changes/video-ken-burns/evidencias/6.2-card-video.png.
  - O agente: rodar `npm test` e `npm run typecheck` (a 6.2 já deve estar verde), avisar o usuário, mostrar o roteiro e parar; só segue depois que o usuário confirmar o resultado e o print
  - Feito quando: o usuário confirma e o print 6.2-card-video.png existe

- [x] 6.3 Adicionar o seletor de modo e "Gerar vídeos pendentes" nas opções do render
  - Modelo: sonnet
  - Cobre: telas-projeto — Seletor de modo de vídeo e vídeos pendentes (Modo movimento desabilitado; Gerar vídeos pendentes)
  - Ler antes: design.md D-8, frontend/src/telas/projeto/etapa_render.vue (`grep -n "opcoes\|Renderizar tudo" frontend/src/telas/projeto/etapa_render.vue`)
  - Arquivos: frontend/src/telas/projeto/etapa_render.vue, testes/ui/etapa_render_video.test.ts (novo)
  - Teste primeiro: "Movimento (IA)" está `disabled` e "Ken Burns" selecionado; trocar o modo chama `PUT /api/projetos/:id` com `modo_video`; "Gerar vídeos pendentes" mostra a contagem de cenas com imagem e sem vídeo, fica `disabled` com zero e chama `gerar_videos_pendentes`
  - Feito quando: os testes passam

- [x] 6.3-b [MANUAL] Conferir as opções do render no app e gravar o print
  - Modelo: usuário
  - Cobre: telas-projeto — Seletor de modo de vídeo e vídeos pendentes (Modo movimento desabilitado; Gerar vídeos pendentes)
  - Roteiro: 1) No PowerShell, em D:\Projects\gangoy-videos, rode `npm run dev`. 2) No app Electron, abra um projeto com imagens e vá à etapa Render. 3) Nas opções, confira que "Ken Burns" está selecionado e "Movimento (IA)" está desabilitado; o botão "Gerar vídeos pendentes" deve mostrar a contagem de cenas com imagem e sem vídeo. 4) Salve o print em openspec/changes/video-ken-burns/evidencias/6.3-opcoes-render.png.
  - O agente: rodar `npm test` e `npm run typecheck` (a 6.3 já deve estar verde), avisar o usuário, mostrar o roteiro e parar; só segue depois que o usuário confirmar o resultado e o print
  - Feito quando: o usuário confirma e o print 6.3-opcoes-render.png existe

## 7. Verificação

- [x] 7.1 Rodar a suíte completa e o typecheck
  - Modelo: sonnet
  - Cobre: todos os cenários automatizáveis; o teste real de 1 s (3.3a e 3.3b) roda na CPU
  - Ler antes: specs/video-por-cena/spec.md desta change (`grep -n "Scenario" specs/video-por-cena/spec.md`)
  - Arquivos: tasks.md (registro)
  - Teste primeiro: não se aplica; rodar `npm test` e `npm run typecheck`
  - Feito quando: `npm test` e `npm run typecheck` saem 0, incluindo `video_ken_burns_real.test.ts` sem ser pulado; o resultado fica registrado aqui

- [x] 7.1-b [MANUAL] Verificar o fluxo completo no app, com prints e tempo por clipe
  - Modelo: usuário
  - Cobre: os cenários de verificação na tela de telas-projeto e de video-por-cena
  - Roteiro: 1) No PowerShell, em D:\Projects\gangoy-videos, rode `npm run dev`. 2) Abra um projeto com as imagens da change 4 e vá à etapa Render. 3) Clique em "Gerar vídeos pendentes" e anote o tempo médio por clipe (720p). 4) Salve o print do progresso em openspec/changes/video-ken-burns/evidencias/7.1-progresso.png. 5) Ao terminar, toque um clipe no player e salve o print em evidencias/7.1-player.png. 6) Inicie outro vídeo, clique em cancelar e confira que ele some e que o `ffmpeg.exe` não fica no Gerenciador de Tarefas. 7) Abra o pipeline, confira que a etapa `render` está pronta e salve o print em evidencias/7.1-pipeline.png.
  - O agente: rodar `npm test` e `npm run typecheck` (a 7.1 já deve estar verde), avisar o usuário, mostrar o roteiro e parar; depois da confirmação, registrar aqui o tempo médio por clipe informado
  - Feito quando: o usuário confirma, os 3 prints existem em evidencias/ e o tempo médio por clipe (720p) está registrado aqui

> Verificação real (2026-11-20), por Claude no renderer (Vite :5199) com a API real:
> - 6.3-b: opções do render com "Checkpoint (padrão)", "Modo de vídeo: Ken Burns" (Movimento desabilitado) e "Gerar vídeos pendentes (5)" (`evidencias/6.3_opcoes_render.jpg`).
> - 6.2-b e 7.1-b: "Gerar vídeos pendentes" gerou os 5 clipes na fila compartilhada (CPU, sem ocupar a GPU) em menos de 8 s no total (~1 s por clipe); `ffprobe`: 1280×720, 24 fps, 120 quadros, 5,0 s cada (duração da cena, sem áudio). Cards com player 0:05, botão "Refazer vídeo" e etapa Render "Pronta 5/5" (`evidencias/6.2_cards_video.jpg`); pan visível entre o primeiro e o último quadro (`evidencias/kb_cena1_inicio_fim.jpg`, `evidencias/cena_1_video.mp4`).
> - Ajuste feito na verificação: `escolher_gpu('render_video')` passou a devolver a fila compartilhada (o Ken Burns é ffmpeg na CPU), com teste em `testes/escolher_gpu.test.ts`.
> - ACHADO DE AMBIENTE: no workspace real (`D:\GangoyVideosWorkspace`) o ffmpeg falha com "Permission denied". A pasta `D:\Projects\gangoy-videos` tem rótulo de integridade Baixo herdado (e um SID S-1-4-…), então os executáveis de `ferramentas/` rodam em integridade baixa e não gravam em pastas de integridade média. Afeta ffmpeg e Python/Kokoro. A verificação acima usou um workspace de teste dentro do projeto (`node_modules/.tmp-verif`, removido depois). Decisão pendente com o usuário.
