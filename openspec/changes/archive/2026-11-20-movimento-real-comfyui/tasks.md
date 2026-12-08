# Tasks

Decisões: `design.md` (D1 a D13). Onde o trecho a ler é longo, a tarefa dá uma âncora de `grep`.

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas **[MANUAL]** param o agente: ele roda `npm test` e `npm run typecheck`, avisa o
> usuário, mostra o roteiro e só segue quando o usuário confirmar. Testes automatizados nunca
> baixam pesos nem falam com o ComfyUI real (fakes HTTP locais e ffmpeg fake). Download de pesos
> só por clique do usuário nas tarefas manuais. Nunca rode `ollama stop`, `pull` ou `rm`.

## 1. Dados do projeto

- [x] 1.1 Migration `014` e campos `modelo_movimento` e `fallback_ken_burns` no contrato
  - Modelo: sonnet
  - Cobre: projetos — Modo de vídeo por projeto (Default e persistência; Valor inválido; Migração de projeto existente)
  - Ler antes: `banco/migrations/011_modo_video.sql`, `grep -n "modo_video" backend/contratos/esquema_projeto.ts compartilhado/contratos/projeto.ts backend/modulos/projetos.ts`, design.md D1
  - Arquivos: `banco/migrations/014_modelo_movimento.sql` (novo), `backend/contratos/esquema_projeto.ts`, `compartilhado/contratos/projeto.ts`, `backend/modulos/projetos.ts`, `testes/projetos_movimento.test.ts` (novo)
  - Contexto: `fallback_ken_burns` é booleano no contrato e `INTEGER 0/1` no banco; `modelo_movimento` enum `ltx|wan` default `ltx`.
  - Teste primeiro: os 3 cenários pela API (`criar_servidor` com banco em memória), incluindo `PATCH` com `modelo_movimento: "sora"` → 400 citando o campo
  - Feito quando: o teste novo e `npm test` verdes

## 2. Pesos de movimento

- [x] 2.1 Catálogo com tipos e pastas por tipo, e os 5 arquivos de movimento
  - Modelo: sonnet
  - Cobre: modelos-peso — Catálogo de modelos com estado de instalação (Pasta por tipo; os 3 cenários antigos seguem verdes)
  - Ler antes: `backend/modulos/catalogo_modelos.ts:1-60` e `grep -n "pasta_modelo" backend/modulos/catalogo_modelos.ts`, `compartilhado/contratos/modelos.ts`, design.md D11 (tabela e sha256)
  - Arquivos: `backend/modulos/catalogo_modelos.ts`, `compartilhado/contratos/modelos.ts`, `testes/catalogo_tipos.test.ts` (novo)
  - Contexto: `tipo` vira `checkpoint|diffusion_model|text_encoder|vae`; `pasta_modelo` usa o mapa tipo → `checkpoints|diffusion_models|text_encoders|vae`; campo opcional `pacote: 'ltx'|'wan'`. `arquivos_checkpoint` e `primeiro_checkpoint_instalado` continuam filtrando `checkpoint` **sem** pacote (o checkpoint do LTX não pode virar checkpoint de imagem).
  - Teste primeiro: item `text_encoder` instalado de servidor fake vai para `models/text_encoders`; `arquivos_checkpoint()` não inclui o arquivo do LTX
  - Feito quando: o teste novo, `catalogo_modelos*.test.ts`, `rotas_modelos.test.ts` e `npm test` verdes

- [x] 2.2 Módulo `pacotes_movimento.ts` com estado, bytes que faltam e checagem de pesos
  - Modelo: sonnet
  - Cobre: movimento-ia — Pacotes de pesos de movimento (Pacote parcial); Checagens antes do envio (Pesos ausentes, parte da mensagem)
  - Ler antes: design.md D10 e D11; `grep -n "export function estado_modelo\|export function modelo_baixando" backend/modulos/catalogo_modelos.ts`
  - Arquivos: `backend/modulos/pacotes_movimento.ts` (novo), `testes/pacotes_movimento.test.ts` (novo)
  - Contexto: exporta `PACOTES` (`ltx`, `wan`: nome, ids dos arquivos, `vram_min_gb` 6 e 9, `nos_exigidos` de D4/D5), `estado_pacote(id, opcoes)` → `{ estado, tamanho_bytes, faltam_bytes, arquivos }` e `garantir_pesos_movimento(modelo, opcoes)` que lança `ErroOperacional` 422 "Faltam X GB de pesos do <nome>" com sugestão "Clique em Instalar pesos na etapa Render".
  - Teste primeiro: pasta temporária com 1 dos 3 arquivos do `wan` → `parcial` e `faltam_bytes` certo; nenhum → `ausente`; todos → `instalado`; `garantir_pesos_movimento` lança com o tamanho
  - Feito quando: o teste novo verde

- [x] 2.3 Rotas `GET /api/movimento/pacotes` e `POST /api/movimento/pacotes/:id/instalar`
  - Modelo: sonnet
  - Cobre: movimento-ia — Pacotes de pesos de movimento (Instalar baixa só o que falta)
  - Ler antes: `backend/rotas/modelos.ts`, `grep -n "registrar_rotas_modelos" backend/servidor.ts`, design.md D11
  - Arquivos: `backend/rotas/movimento.ts` (novo), `backend/servidor.ts`, `compartilhado/contratos/movimento.ts` (novo), `testes/rotas_movimento.test.ts` (novo)
  - Contexto: instalar responde 202 e baixa em sequência (`for … await instalar_modelo`) só os ausentes, emitindo `modelo_progresso`; id desconhecido 404; tudo instalado 200. `deps_modelos` injetável como em `rotas_modelos.test.ts`.
  - Teste primeiro: servidor HTTP fake com catálogo de tamanhos pequenos; pacote com 1 arquivo já presente → o fake recebe uma única requisição e o `GET` termina `instalado`
  - Feito quando: o teste novo e `npm test` verdes

- [x] 2.4 Componente `pacote_movimento.vue` na seção Modelos da tela Sistema
  - Modelo: sonnet
  - Cobre: movimento-ia — Pacotes de pesos de movimento (visível); telas-projeto — Seletor de modo (parte do chip e do botão)
  - Ler antes: `frontend/src/componentes/secao_modelos.vue`, `grep -n "modelo_progresso" frontend/src/stores/fila.ts`, `grep -n "modelos" frontend/src/api.ts`
  - Arquivos: `frontend/src/api.ts`, `frontend/src/componentes/pacote_movimento.vue` (novo), `frontend/src/componentes/secao_modelos.vue`, `testes/ui/pacote_movimento.test.ts` (novo)
  - Contexto: props `pacote_id`; mostra nome, `chip_status` (instalado/parcial/ausente/baixando), botão "Instalar pesos (X GB)" com `faltam_bytes` legível, barra por arquivo a partir de `modelo_progresso`; emite `instalado` ao fim. A seção Modelos lista os dois pacotes abaixo do catálogo.
  - Teste primeiro: com `api` fake e eventos `modelo_progresso` simulados, o botão mostra o tamanho que falta, a barra avança e o chip vira "instalado"
  - Feito quando: o teste novo e `npm test` verdes

- [x] 2.5 [MANUAL] Instalar o pacote LTX pela tela Sistema
  - Modelo: usuário
  - Cobre: movimento-ia — Pacotes de pesos de movimento; modelos-peso — Pasta por tipo
  - Roteiro: 1) `npm run dev`; 2) Sistema › Modelos: os pacotes LTX-Video (~11,5 GB) e Wan 2.2 5B (~18,1 GB) aparecem com o tamanho antes de qualquer download; 3) clique "Instalar pesos" do LTX e acompanhe a barra arquivo por arquivo; 4) confira `ferramentas\comfyui\models\checkpoints\ltxv-2b-0.9.6-distilled-04-25.safetensors` e `...\text_encoders\t5xxl_fp8_e4m3fn_scaled.safetensors`; 5) se quiser testar o Wan, repita (pode ficar para a 5.3); 6) anote aqui o resultado.
  - Resultado (2026-11-20): pacote LTX instalado pela tela (20:49–20:50); `ltxv-2b-0.9.6-distilled-04-25.safetensors` (6.340.744.028 bytes) em `checkpoints` e `t5xxl_fp8_e4m3fn_scaled.safetensors` (5.157.348.688 bytes) em `text_encoders`; Sistema mostra "instalado" nos dois. Wan não instalado.

## 3. ComfyUI: GPU, envio e erros

- [x] 3.1 `Config.gpu_comfyui` e roteamento de `render_imagem`/`render_movimento`
  - Modelo: sonnet
  - Cobre: fila-jobs — Executor de jobs por GPU (Imagem e movimento no mesmo worker)
  - Ler antes: `backend/modulos/agendador_gpu.ts` (grep `export function escolher_gpu`), `grep -n "escolher_gpu" backend/modulos/executor_jobs.ts`, `grep -n "url_comfyui" backend/config.ts`, design.md D9
  - Arquivos: `backend/config.ts`, `backend/modulos/agendador_gpu.ts`, `backend/modulos/executor_jobs.ts`, `testes/agendador_gpu_comfyui.test.ts` (novo)
  - Contexto: `escolher_gpu(nome, gpus, gpu_comfyui = '0')`; índice fora da lista de GPUs cai para `'0'`. O executor lê `config.gpu_comfyui` (dep opcional).
  - Teste primeiro: com `gpu_comfyui: '1'` e 2 GPUs, `render_imagem` e `render_movimento` → `'1'`; `render_video` → `null`; `carregar_config({ GANGOY_GPU_COMFYUI: '1' })` → `'1'`, padrão `'0'`
  - Feito quando: o teste novo, `agendador.test.ts`, `config.test.ts` e `npm test` verdes

- [x] 3.2 Auto-início com `--cuda-device` e `CUDA_DEVICE_ORDER`
  - Modelo: haiku
  - Cobre: auto-abrir-comfyui — Auto-início do ComfyUI no carregamento (GPU configurada)
  - Ler antes: `backend/modulos/servico_comfyui.ts:175-225`, `grep -n "iniciar_processo" backend/servidor.ts`
  - Arquivos: `backend/modulos/servico_comfyui.ts`, `backend/servidor.ts`, `testes/auto_ligar_comfyui.test.ts`
  - Contexto: `iniciar_processo(['main.py','--cache-none','--cuda-device', gpu], { env: { CUDA_DEVICE_ORDER: 'PCI_BUS_ID' } })`; o spawn real mescla `opts.env` com `process.env`.
  - Teste primeiro: probe fake registra os argumentos; com GPU `1` inclui `--cuda-device 1` e o ambiente
  - Feito quando: os testes de auto-início e `npm test` verdes

- [x] 3.3 `enviar_imagem`, `nos_presentes` e mensagem de erro no `aguardar`
  - Modelo: sonnet
  - Cobre: movimento-ia — Checagens antes do envio (Nó ausente, parte); Falta de VRAM e fallback (detecção do erro de memória)
  - Ler antes: `backend/modulos/servico_comfyui.ts:30-135`, `testes/servico_comfyui_aguardar.test.ts` (como o fake HTTP é montado), design.md D6 e D10
  - Arquivos: `backend/modulos/servico_comfyui.ts`, `testes/servico_comfyui_movimento.test.ts` (novo)
  - Contexto: `enviar_imagem(caminho, nome, url, signal)` faz `POST /upload/image` com `FormData` (`image`, `subfolder: gangoy`, `type: input`, `overwrite: true`) e devolve `gangoy/<nome>`; `nos_presentes(nomes, url)` devolve os ausentes via `GET /object_info/<nó>`; `aguardar` acrescenta `mensagem?` lida de `status.messages` (`execution_error.exception_message`) e exporta `erro_de_memoria(mensagem)`.
  - Teste primeiro: fake recebe o multipart com o nome certo; fake sem `Wan22ImageToVideoLatent` → lista com ele; histórico com `execution_error` "CUDA out of memory" → `mensagem` e `erro_de_memoria` true
  - Feito quando: o teste novo e `servico_comfyui*.test.ts` verdes

- [x] 3.4 GPU do ComfyUI escolhida na tela Sistema
  - Modelo: sonnet
  - Cobre: fila-jobs — Executor de jobs por GPU (Imagem e movimento no mesmo worker); design D13
  - Ler antes: design.md D9 e D13, `grep -n "obter_config\|definir_config" backend/banco.ts`, `backend/rotas/recursos.ts`, `grep -n "SecaoModelos" frontend/src/telas/sistema.vue`
  - Arquivos: `backend/rotas/recursos.ts`, `backend/modulos/agendador_gpu.ts` (ou onde a 3.1 resolveu a GPU), `frontend/src/componentes/seletor_gpu_comfyui.vue` (novo), `frontend/src/telas/sistema.vue`, `testes/gpu_comfyui_config.test.ts` (novo)
  - Contexto: `GET /api/recursos` passa a trazer `gpu_comfyui` efetiva e `gpu_comfyui_fixa` (true quando vem de `GANGOY_GPU_COMFYUI`); `PUT /api/recursos/gpu-comfyui { gpu }` valida contra as GPUs da máquina e grava com `definir_config`; precedência env > config > `"0"`. O seletor fica desabilitado quando fixo pela variável e, após trocar, avisa "Reinicie o ComfyUI para usar a GPU nova".
  - Teste primeiro: PUT com GPU `1` numa máquina fake de 2 GPUs grava e o GET devolve `1`; GPU `5` → 400 em pt-BR; com a env definida o GET devolve a env e `gpu_comfyui_fixa: true`; o componente lista as GPUs e emite o PUT
  - Feito quando: o teste novo e `npm test` verdes

## 4. Workflow e job de movimento

- [x] 4.1 `workflow_movimento.ts`: quadros e grafos LTX e Wan
  - Modelo: sonnet
  - Cobre: movimento-ia — Workflows img2vid nativos (Grafo LTX válido; Grafo Wan válido, parte dos quadros)
  - Ler antes: `backend/modulos/workflow_comfyui.ts`, design.md D4, D5 e D8
  - Arquivos: `backend/modulos/workflow_movimento.ts` (novo), `testes/workflow_movimento.test.ts` (novo)
  - Contexto: exporta `quadros_movimento(modelo, duracao_s)` → `{ quadros, fator }`, `montar_workflow_movimento({ modelo, imagem, prompt, negativo, seed, quadros })`. Nomes de nós e entradas exatamente como em D4/D5 (conferidos no `object_info`).
  - Teste primeiro: LTX 4 s → 97 quadros, fator 1; Wan 6 s → 121, fator ≈ 1,19; LTX 6 s → 145; todo `[id, saída]` aponta para nó existente; contém os nós listados nos cenários
  - Feito quando: o teste novo verde

- [x] 4.2 Argumentos do ffmpeg para converter o clipe
  - Modelo: haiku
  - Cobre: movimento-ia — Job de vídeo por movimento (resolução e duração); Workflows img2vid nativos (esticar)
  - Ler antes: `backend/modulos/ken_burns.ts` (grep `export function montar_args_ken_burns`), design.md D7
  - Arquivos: `backend/modulos/conversao_movimento.ts` (novo), `testes/conversao_movimento.test.ts` (novo)
  - Contexto: `montar_args_conversao({ entrada, saida, duracao_s, fator, largura, altura })` com `setpts` só se fator > 1, `scale=…:force_original_aspect_ratio=increase,crop=…`, `fps=24`, `-t`, `libx264`, `yuv420p`, `-progress pipe:1`.
  - Teste primeiro: fator 1 sem `setpts`; fator 1,19 com `setpts=1.19*PTS`; 1080p → `crop=1920:1080`
  - Feito quando: o teste novo verde

- [x] 4.3 Job `render_movimento`: caminho feliz e cancelamento
  - Modelo: opus
  - Cobre: movimento-ia — Job de vídeo por movimento (Clipe gerado com ComfyUI fake; Cena sem imagem); Cancelamento do movimento (Cancelar durante a espera); Checagens antes do envio (Nó ausente)
  - Ler antes: `backend/modulos/job_render_imagem.ts`, `backend/modulos/job_video_ken_burns.ts:1-100`, design.md D7, D10 e D12
  - Arquivos: `backend/modulos/job_movimento.ts` (novo), `testes/job_movimento.test.ts` (novo)
  - Contexto: `criar_manipulador_render_movimento(deps)` com `deps = { url_comfyui, relogio, ffmpeg_binario, executar_ffmpeg?, listar_gpus, gpu_comfyui }`. Parâmetros = os do Ken Burns + `modelo`, `prompt`, `negativo`, `fallback_ken_burns`.
  - Dica: ordem = checar imagem → `nos_presentes` → `enviar_imagem` → `montar_workflow_movimento` → `enviar_prompt` → `aguardar` (com `ao_poll` → progresso estimado) → `extrair_arquivo` → `/view` para `clipe.tmp.webm` → `gravar_atomico(video.mp4)` com o ffmpeg de 4.2 → apagar o `.webm`. Cancelado: `aguardar` já chama `/interrupt`; não toque no `video.mp4` anterior.
  - Teste primeiro: fake HTTP do ComfyUI (upload, object_info, prompt, history, view com bytes quaisquer) + ffmpeg fake que grava a saída → progresso 100 e `video.mp4`; sem imagem → erro sem requisição; nó ausente → erro sem `/prompt`; cancelar durante o histórico → `/interrupt` e `video.mp4` anterior igual
  - Feito quando: o teste novo verde

- [x] 4.4 Falta de VRAM e fallback para Ken Burns no job
  - Modelo: sonnet
  - Cobre: movimento-ia — Falta de VRAM e fallback para Ken Burns (Fallback ligado; Fallback desligado)
  - Ler antes: `backend/modulos/job_movimento.ts`, design.md D10
  - Arquivos: `backend/modulos/job_movimento.ts`, `testes/job_movimento_vram.test.ts` (novo)
  - Contexto: antes do upload compara `listar_gpus()[gpu].vram_livre_gb` com `PACOTES[modelo].vram_min_gb`; depois do `aguardar`, `erro_de_memoria(mensagem)`. Fallback chama `executar_video_ken_burns` com a etapa "Ken Burns (sem VRAM)".
  - Teste primeiro: VRAM 2 GB + fallback → nenhum `/prompt` e `video.mp4` pelo ffmpeg fake; histórico com OOM sem fallback → erro "Faltou memória de vídeo" com sugestão
  - Feito quando: os testes de 4.3 e 4.4 verdes

- [x] 4.5 Enfileirar `render_movimento` com o prompt da cena
  - Modelo: sonnet
  - Cobre: video-por-cena — Geração dos vídeos pendentes (Modo movimento com pesos instalados, parte)
  - Ler antes: `backend/modulos/enfileirar_video.ts`, `grep -n "montar_prompt_cena" -A20 backend/rotas/render.ts`, design.md D2 e D12
  - Arquivos: `backend/modulos/prompt_cena.ts`, `backend/rotas/render.ts`, `backend/modulos/enfileirar_video.ts`, `testes/enfileirar_movimento.test.ts` (novo)
  - Contexto: mover a montagem do prompt da rota para `prompt_da_cena(banco, projeto, ordem)` em `prompt_cena.ts` (a rota passa a chamá-la); `enfileirar_video_cena` usa `render_movimento` no modo `movimento`, com `modelo`, `prompt` (+ sufixo de D12), `negativo` e `fallback_ken_burns`.
  - Teste primeiro: projeto em `movimento`/`wan` → job `render_movimento` com referência `video:<id>:cena_2` e parâmetros com `modelo: 'wan'`; em `ken_burns` segue `render_video`
  - Feito quando: o teste novo, `rotas_video.test.ts` e `npm test` verdes

- [x] 4.6 Registrar o manipulador, encadear nos dois modos e 422 por pesos
  - Modelo: sonnet
  - Cobre: render-comfyui — Renderização de vídeo por cena (Imagem concluída encadeia o vídeo); video-por-cena — Geração dos vídeos pendentes (Modo movimento ainda indisponível); movimento-ia — Checagens antes do envio (Pesos ausentes)
  - Ler antes: `backend/modulos/manipuladores_jobs.ts`, `grep -n "garantir_modo_video_disponivel\|erro_movimento_em_breve\|executores_video" -r backend testes`
  - Arquivos: `backend/modulos/manipuladores_jobs.ts`, `backend/modulos/job_video_ken_burns.ts`, `backend/rotas/render.ts`, `testes/rotas_video.test.ts`, `testes/rotas_movimento_video.test.ts` (novo)
  - Contexto: remover `erro_movimento_em_breve` e o executor `movimento`; nas rotas, `garantir_pesos_movimento` (2.2) antes do 202 quando o modo é `movimento`; o cenário antigo "em breve" do `rotas_video.test.ts` passa a esperar 202 com pesos instalados (pasta temporária com arquivos do tamanho de um catálogo fake).
  - Teste primeiro: imagem concluída em projeto `movimento` encadeia `render_movimento`; `wan` sem pesos → 422 com o tamanho; com pesos → 202
  - Feito quando: os testes e `npm test` verdes

## 5. Tela e verificação real

- [x] 5.1 Seletor com três modos, pesos e fallback na etapa Render
  - Modelo: sonnet
  - Cobre: telas-projeto — Seletor de modo de vídeo e vídeos pendentes (Três modos e estado dos pesos; Modo movimento desabilitado)
  - Ler antes: `grep -n "itens_modo\|trocar_modo_video\|salvar_projeto\|pendentes" frontend/src/telas/projeto/etapa_render.vue`, `testes/ui/etapa_render_video.test.ts`
  - Arquivos: `frontend/src/telas/projeto/etapa_render.vue`, `frontend/src/modo_video.ts` (novo), `testes/ui/etapa_render_movimento.test.ts` (novo)
  - Contexto: `modo_video.ts` converte `ken_burns|ltx|wan` ↔ (`modo_video`, `modelo_movimento`). Com `ltx`/`wan`: `pacote_movimento` (2.4) e um `v-switch` "Usar Ken Burns se faltar memória de vídeo" (`fallback_ken_burns`). "Gerar vídeos pendentes" desabilita se o pacote não está `instalado`.
  - Teste primeiro: o cenário "Três modos e estado dos pesos" com `api` fake
  - Feito quando: o teste novo, `etapa_render*.test.ts` e `npm test` verdes

- [x] 5.2 Modo de vídeo no passo Técnica do wizard
  - Modelo: haiku
  - Cobre: telas-projeto — Seletor de modo de vídeo e vídeos pendentes (Modo escolhido no wizard)
  - Ler antes: `grep -n "resolucao\|Tecnica" frontend/src/componentes/projeto/passo_tecnica.vue frontend/src/telas/novo_projeto.vue`
  - Arquivos: `frontend/src/componentes/projeto/passo_tecnica.vue`, `frontend/src/telas/novo_projeto.vue`, `testes/ui/passo_tecnica.test.ts`
  - Contexto: `v-select` com os três itens de `frontend/src/modo_video.ts`; o `criar_projeto` envia `modo_video` e `modelo_movimento`. Pesos só se instalam na etapa Render ou em Sistema.
  - Teste primeiro: escolher "Wan 2.2 5B (qualidade)" emite `modo_video: 'movimento'` e `modelo_movimento: 'wan'`
  - Feito quando: o teste e `npm test` verdes

- [x] 5.3 [MANUAL] Movimento real no ComfyUI (LTX, Wan, VRAM e cancelar)
  - Modelo: usuário
  - Cobre: movimento-ia — Clipe real no ComfyUI; telas-projeto — Instalar pesos pela tela, Gerar vídeos pendentes, Modo escolhido no wizard; auto-abrir-comfyui — GPU configurada
  - Roteiro: 1) `nvidia-smi` e anote qual GPU o Ollama ocupa; em Sistema, escolha a outra GPU para o ComfyUI e reinicie-o; 2) no app, crie um projeto pelo wizard com "LTX-Video (leve)", gere o enredo e as imagens; 3) etapa Render: com o pacote instalado (2.5), "Gerar vídeos pendentes": cada card mostra % e termina com o player com movimento; 4) durante um job, `nvidia-smi` mostra o python do ComfyUI na GPU esperada; anote o pico de VRAM; 5) troque para "Wan 2.2 5B (qualidade)", instale os pesos pela etapa (o botão mostra ~18,1 GB antes) e refaça uma cena; anote tempo e pico de VRAM; 6) cancele um vídeo no meio: o card fica "Interrompida" e o clipe anterior continua; 7) com o fallback ligado e a GPU ocupada (ex.: um modelo grande no Ollama na mesma GPU), gere uma cena: o card termina com etapa "Ken Burns (sem VRAM)"; 8) anote aqui os picos de VRAM para ajustar `vram_min_gb` (D10) e se o LTX distilled rodou bem; se não rodar, troque para o 0.9.5 de reserva (D11/D13).
  - Resultado parcial (2026-11-20, RTX 5060 Ti como GPU do ComfyUI; Ollama na 5070 Ti): passos 1, 3, 4, 6 e 7 OK. ComfyUI subiu com `--cuda-device 1` (`/system_stats`: RTX 5060 Ti). Cena 1 do "O farol da Lia": nós `LTXVImgToVideo`/`LTXVScheduler`/`SamplerCustom`/`SaveWEBM` executados; `video.mp4` 1280x720, 24 fps, 120 quadros, 5 s, com movimento real (câmera desliza, reflexo da água muda); o LTX levou ~20 s; pico de VRAM 14,8 GB (imagem SDXL: 7,1 GB). Com a mesma seed o LTX gera o mesmo arquivo. Cancelar no meio: job `interrompido`, card mostra "Cancelado", `video.mp4` anterior intacto (mesmo md5), ComfyUI ocioso e VRAM liberada. Fallback: com 12 GB ocupados (3,4 GB livres), a 1ª tentativa NÃO caiu no Ken Burns: o LTX rodou assim mesmo e o pré-check não disparou porque `fonte_sistema.listar_gpus()` lia o `nvidia-smi` uma vez por processo (VRAM livre congelada no boot). Corrigido: a lista de GPUs expira em 2 s (`perfil_recursos.ts`, teste `vram_livre_atualiza`); depois disso a etapa terminou "Ken Burns (sem VRAM)". `vram_min_gb` do LTX (6) mantido: ele rodou com 3,4 GB livres, então o mínimo é conservador. Passo 2 feito num projeto existente (o modo no wizard está coberto pelos testes de UI e foi conferido no Chrome).
  - Wan (passo 5, 2026-11-20): pesos instalados pela tela Sistema (`wan2.2_ti2v_5B_fp16` 9.999.658.848 bytes, `wan2.2_vae` 1.409.400.960, `umt5_xxl_fp8_e4m3fn_scaled` 6.735.906.897; ~10 min de download). A 1ª geração estourou o limite fixo de 5 min do `aguardar` e o ComfyUI seguiu ocupando a GPU até terminar: o Wan leva ~790 s por cena de 5 s em 720p na RTX 5060 Ti, com pico de 13,9 GB. Corrigido: limite por modelo (`LIMITE_MS`: LTX 5 min, Wan 30 min), progresso esperado do Wan 800 s e `POST /interrupt` no timeout (testes `tempo_limite_ms define o limite...` e `limites de tempo do movimento`). Depois disso o Wan concluiu pelo app em ~13 min: `video.mp4` 1280x720, 24 fps, 120 quadros, movimento suave e coerente (evidência `5.3-wan-cena1-quadros.jpg`). O projeto voltou ao modo LTX.

## 6. Verificação final

- [x] 6.1 Suíte completa, typecheck, documentação e conferência dos cenários
  - Modelo: haiku
  - Cobre: todos os cenários automatizados das specs da change
  - Arquivos: `docs/003-reanalise/roadmap.md` (seção 3: registrar `014` change 9), `openspec/changes/movimento-real-comfyui/tasks.md`
  - Teste primeiro: não se aplica
  - Feito quando: `npm test` e `npm run typecheck` verdes; `grep -rn "8188\|11434" backend --include=*.ts | grep -v config.ts` vazio; cada cenário "teste automatizado" das specs tem teste citado em alguma tarefa; `npx openspec validate movimento-real-comfyui --strict` passa; `graphify update .` rodado se existir `graphify-out/graph.json`

## Workflow follow-up

- Antes do `apply`, regra 8b do roadmap (validar contra as specs principais atuais).
- Depois da 6.1 e das tarefas manuais, `/opsx:archive movimento-real-comfyui`.
