# Tasks

Pressupõe as changes 1–3 aplicadas. Linhas de `servidor.ts` citadas são de antes delas: se a
rota tiver mudado de arquivo, localize com o `grep` indicado. Decisões em `design.md` (D1–D12).

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Catálogo de modelos e seção Modelos

- [x] 1.1 Criar o catálogo e a detecção de instalados
  - Modelo: sonnet
  - Cobre: modelos-peso — Catálogo de modelos com estado de instalação (3 cenários)
  - Ler antes: design.md D1–D2; backend/modulos/instalar_ferramentas.ts:1-60, 200-240, 465-476
  - Arquivos: backend/modulos/catalogo_modelos.ts (novo), backend/modulos/instalar_ferramentas.ts, testes/catalogo_modelos.test.ts (novo)
  - Teste primeiro: `estado_modelo` devolve `ausente` sem arquivo, `ausente` com só `.part` ou tamanho diferente, `instalado` com tamanho igual (pasta temporária e catálogo injetado com `tamanho_bytes` pequeno); `baixar` aceita `{ timeout_ms }` opcional sem quebrar `testes/instalar_ferramentas.test.ts`
  - Feito quando: testes novos e `instalar_ferramentas.test.ts` passam; `curl -sI` na URL do D1 confirmou `x-linked-size` e `x-linked-etag` (anotar o resultado em design.md D1 se divergir)

- [x] 1.2 Implementar a instalação com `.part`, sha256 e progresso
  - Modelo: sonnet
  - Cobre: modelos-peso — Instalação de modelo com progresso (download, hash divergente, falha de rede)
  - Ler antes: design.md D2; backend/modulos/catalogo_modelos.ts; testes/job_render_imagem.test.ts:20-70 (padrão de servidor HTTP fake)
  - Arquivos: backend/modulos/catalogo_modelos.ts, testes/catalogo_modelos_instalar.test.ts (novo)
  - Teste primeiro: com `http.createServer` em `127.0.0.1:0` servindo 300 KB, `instalar_modelo(id, deps, ao_progresso)` grava o arquivo final, chama `ao_progresso` com `bytes` crescentes e termina em `concluido`; com sha256 errado, apaga o `.part` e termina em `erro`; HTTP 500 → `erro` e estado `ausente`; espaço livre insuficiente (statfs injetado) → `erro` sem baixar; segunda chamada simultânea reusa a mesma promessa
  - Feito quando: testes passam sem acesso à rede

- [x] 1.3 Expor as rotas de modelos com contrato compartilhado
  - Modelo: sonnet
  - Cobre: modelos-peso — Catálogo (rota), Instalação de modelo com progresso (202, evento `modelo_progresso`) e Instalação idempotente
  - Ler antes: design.md D2; backend/servidor.ts:191-228 (rotas de ferramentas e `emitir_evento`); backend/rotas/evento.ts; um arquivo de `compartilhado/contratos/` da change 1 como modelo
  - Arquivos: compartilhado/contratos/modelos.ts (novo), backend/rotas/modelos.ts (novo), backend/servidor.ts, testes/rotas_modelos.test.ts (novo)
  - Teste primeiro: `GET /api/modelos/catalogo` valida no esquema zod; `POST /api/modelos/x/instalar` → 404 `{ erro }`; instalado → 200; ausente → 202 e, com servidor fake, chega `modelo_progresso` com `fase: "concluido"` (deps e raiz injetadas)
  - Feito quando: testes passam e `npm run typecheck` sem erro

- [x] 1.4 Guardar o progresso de modelos na store da fila
  - Modelo: sonnet
  - Cobre: modelos-peso — Seção Modelos (dados)
  - Ler antes: design.md D12; frontend/src/stores/fila.ts; frontend/src/api.ts (trechos de ferramentas, `grep -n ferramenta`)
  - Arquivos: frontend/src/api.ts, frontend/src/stores/fila.ts, testes/ui/fila_modelos.test.ts (novo)
  - Teste primeiro: ao receber `modelo_progresso` simulado, `progresso_modelos[id]` reflete `fase`, `bytes` e `total`; `api.listar_modelos()` e `api.instalar_modelo(id)` usam `API_BASE`
  - Feito quando: teste passa; nenhum `fetch` cru fora do `api.ts`

- [x] 1.5 Criar a seção Modelos na tela Sistema
  - Modelo: sonnet
  - Cobre: modelos-peso — Seção Modelos (Instalar pela tela)
  - Ler antes: frontend/src/telas/sistema.vue (change 2; `grep -rn "Sistema" frontend/src/router.ts`); frontend/src/componentes/base/chip_status.vue; frontend/src/stores/fila.ts
  - Arquivos: frontend/src/componentes/secao_modelos.vue (novo), frontend/src/telas/sistema.vue, testes/ui/secao_modelos.test.ts (novo)
  - Teste primeiro: com catálogo mockado (um ausente) e eventos na store, o clique em "Instalar" chama a API, a barra mostra "45%" e, no `concluido`, o chip mostra "instalado"; no `erro`, mostra mensagem e sugestão
  - Feito quando: teste passa e `npm run typecheck` sem erro (o print da tela fica na 1.5b)

- [x] 1.5b [MANUAL] Conferir a seção Modelos na tela e gravar o print
  - Modelo: usuário
  - Cobre: modelos-peso — Seção Modelos (verificação na tela)
  - Roteiro: 1) em um terminal `powershell`, na raiz do projeto, rode `npm run dev`; 2) abra o app Electron, vá em Sistema e localize a seção Modelos; 3) confira que o catálogo lista o SDXL com chip "ausente" (ou "instalado", se já baixado) e o botão "Instalar"; 4) salve o print como `openspec/changes/imagem-real-por-cena/evidencias/1.5_modelos.png`; 5) responda ao agente "ok" ou descreva o que divergiu
  - O agente: antes de parar, roda `npm test` e `npm run typecheck`, informa o resultado e o roteiro acima; depois para e pede a confirmação do usuário sem tentar abrir o app nem gerar o print

## 2. Caminhos centralizados e mídia

- [x] 2.1 Criar `pasta_projeto` e `pasta_cena` e usar nos jobs de render e voz
  - Modelo: haiku
  - Cobre: midia-projeto — Rota de mídia (base de caminhos)
  - Ler antes: backend/caminhos.ts; backend/modulos/job_render_imagem.ts:110-125; job_render_video.ts:68-80; job_sintetizar_voz.ts:90-100
  - Arquivos: backend/caminhos.ts, backend/modulos/job_render_imagem.ts, backend/modulos/job_render_video.ts, backend/modulos/job_sintetizar_voz.ts, testes/caminhos.test.ts (novo)
  - Teste primeiro: `pasta_projeto(ws, "a")` = `path.join(ws, "projetos", "a")`; `pasta_cena(ws, "a", 2)` termina em `cena_2`
  - Feito quando: teste novo e `job_render_imagem`, `job_render_video`, `job_sintetizar_voz` tests passam; `grep -n "'projetos'" ` nesses 3 jobs vazio

- [x] 2.2 Usar os helpers no export e nas rotas de estado
  - Modelo: haiku
  - Cobre: midia-projeto — Rota de mídia (base de caminhos)
  - Ler antes: backend/caminhos.ts; backend/modulos/job_exportar.ts:65-120; rotas de estado de render e de voz (`grep -rn "'projetos'" backend`)
  - Arquivos: backend/modulos/job_exportar.ts, backend/servidor.ts (ou o arquivo de rotas que tiver os usos)
  - Teste primeiro: nenhum novo (refactor); rodar `testes/job_exportar.test.ts`, `testes/servidor_f2.test.ts`, `testes/rotas_voz.test.ts` antes e depois
  - Feito quando: os mesmos testes passam e `grep -rn "'projetos', " backend` só aparece em `caminhos.ts` e `workspace.ts`

- [x] 2.3 Criar a rota de mídia com testes de segurança
  - Modelo: sonnet
  - Cobre: midia-projeto — Rota de mídia restrita à pasta do projeto e Tipos de mídia servidos
  - Ler antes: design.md D9; backend/caminhos.ts; backend/servidor.ts trecho de registro de rotas (`grep -n "registrar_rotas" backend/servidor.ts`); middleware `tratar_erro` e `ErroOperacional` (change 1)
  - Arquivos: backend/rotas/midia.ts (novo), backend/servidor.ts, testes/rota_midia.test.ts (novo)
  - Teste primeiro: 200 com `image/png` e bytes iguais; 400 para `../outro/x.png`, `%2e%2e/x.png`, `C:/x.png`, `/etc/x.png`, `cena_1%5C..%5Cx.png`; 415 para `gangoy.sqlite`; 404 para projeto e arquivo ausentes; `Range: bytes=0-99` em `.mp4` → 206 com 100 bytes; `Cache-Control: no-cache`
  - Feito quando: testes passam

- [x] 2.4 Criar o componente `previa_midia`
  - Modelo: sonnet
  - Cobre: midia-projeto — Prévia de mídia no frontend (2 cenários)
  - Ler antes: design.md D10; frontend/src/config.ts; frontend/src/api.ts (cabeçalho e `API_BASE`); frontend/src/componentes/base/estado_tela.vue
  - Arquivos: frontend/src/componentes/base/previa_midia.vue (novo), frontend/src/api.ts, testes/ui/previa_midia.test.ts (novo)
  - Teste primeiro: props `{ projeto_id, caminho: null }` → placeholder; `.png` + `atualizado_em: 5` → `<img src=".../api/midia/<id>/cena_1/imagem.png?v=5">`; `.mp4` → `<video controls>`; `.wav` → `<audio controls>`; evento `error` → texto "Não foi possível carregar a mídia"; mudar `atualizado_em` muda o `src`
  - Feito quando: teste passa; a URL vem de `api.url_midia()`

## 3. Checkpoint do projeto

- [x] 3.1 Adicionar a migration 010 e o campo no contrato
  - Modelo: sonnet
  - Cobre: projetos — Checkpoint do projeto (Migration preserva projetos antigos)
  - Ler antes: banco/migrations/008_job_referencia.sql; testes/migration_008.test.ts; backend/modulos/projetos.ts:41-135; contrato de projeto em compartilhado/contratos (change 1)
  - Arquivos: banco/migrations/010_checkpoint.sql (novo), backend/modulos/projetos.ts, compartilhado/contratos/projeto.ts, testes/migration_010.test.ts (novo)
  - Teste primeiro: banco com projeto criado antes da 010 → depois dela, `obter_projeto` devolve `checkpoint: null`; `criar_projeto` com `checkpoint` grava e devolve o valor
  - Feito quando: testes novos e `testes/projetos.test.ts` passam

- [x] 3.2 Aplicar padrão, validação e `resolver_pesos_render`
  - Modelo: sonnet
  - Cobre: projetos — Checkpoint do projeto (padrão) e Validação do checkpoint na atualização; render-comfyui — Checkpoint não instalado
  - Ler antes: design.md D3; backend/modulos/catalogo_modelos.ts; rotas POST/PUT de projeto (`grep -n "app.post('/api/projetos'\|app.put('/api/projetos/:id'" backend/servidor.ts`)
  - Arquivos: backend/modulos/catalogo_modelos.ts, backend/servidor.ts, compartilhado/contratos/projeto.ts, testes/projetos_checkpoint.test.ts (novo)
  - Teste primeiro: criar sem checkpoint com o SDXL instalado (raiz injetada) → `checkpoint` = arquivo do SDXL; sem nenhum → `null`; PUT com arquivo fora do catálogo → 400 citando `checkpoint`; `resolver_pesos_render` sem checkpoint instalado lança `ErroOperacional` com `sugestao` "instale em Sistema › Modelos"; LoRA ausente em `models/loras` → `ErroOperacional`
  - Feito quando: testes passam

## 4. Prompt, workflow e job de imagem

- [x] 4.1 Criar o montador puro `prompt_cena`
  - Modelo: sonnet
  - Cobre: render-comfyui — Prompt composto por cena e Seed inteiro determinístico por cena
  - Ler antes: design.md D4–D7; backend/servidor.ts:380-392 (`seed_cena`); banco/migrations/004_personagens.sql, 005_cenas.sql, 007_voz.sql
  - Arquivos: backend/modulos/prompt_cena.ts (novo), testes/prompt_cena.test.ts (novo)
  - Teste primeiro: "Ana" na descrição → positivo contém nome e ficha, sem a ficha de Beto; "banana" não traz Ana; `falante: "Beto"` faz Beto o principal; seed igual em duas chamadas, `Number.isSafeInteger` e igual a `seed_de_hex(seed_de_Ana)`; sem personagem → seed da cena; `720p` e `1080p` → 1344×768; negativo não vazio; positivo ≤ 1200 caracteres
  - Feito quando: teste passa; função sem I/O

- [x] 4.2 Validar o grafo contra o esquema de nós e corrigir o workflow SDXL
  - Modelo: sonnet
  - Cobre: render-comfyui — Workflow de imagem válido (Grafo confere com o esquema mínimo); Workflow usa o checkpoint do projeto
  - Ler antes: design.md D8; backend/modulos/workflow_comfyui.ts:1-95; testes/workflow_comfyui.test.ts; ferramentas/comfyui/nodes.py nas classes citadas (`grep -n "^class CheckpointLoaderSimple\|^class KSampler\|^class VAEDecode\|^class SaveImage\|^class LoraLoader\|^class EmptyLatentImage" ferramentas/comfyui/nodes.py`, ler só `INPUT_TYPES` e `RETURN_TYPES` de cada; `CLIPTextEncode` na linha 58)
  - Arquivos: testes/fixtures/comfyui_nos_core.json (novo), testes/apoio/validar_grafo_comfyui.ts (novo), backend/modulos/workflow_comfyui.ts, testes/workflow_comfyui.test.ts
  - Teste primeiro: o grafo atual falha na validação (SaveImage recebe LATENT, LoraLoader sem `lora_name`); depois da correção, grafo com e sem LoRA passa; `ckpt_name` igual ao `checkpoint` recebido; negativo e dimensões vêm dos parâmetros
  - Feito quando: testes passam; o workflow de vídeo não é tocado

- [x] 4.3 Ligar prompt, checkpoint e negativo ao job de imagem
  - Modelo: sonnet
  - Cobre: render-comfyui — Renderização de imagem por cena (bem-sucedida, checkpoint do projeto, checkpoint não instalado)
  - Ler antes: design.md D3, D5, D11; backend/modulos/job_render_imagem.ts:1-30, 100-138; testes/job_render_imagem.test.ts:1-80; função que monta o job de imagem (`grep -rn "executar_render_imagem\|seed_cena" backend`)
  - Arquivos: backend/modulos/job_render_imagem.ts, backend/servidor.ts (ou módulo de render da change 3), testes/job_render_imagem.test.ts, testes/render_prompt_integrado.test.ts (novo)
  - Teste primeiro: com ComfyUI fake que guarda o corpo do `/prompt`, render da cena 1 de projeto com personagem Ana → grafo tem `ckpt_name` do projeto, texto positivo com a ficha de Ana e seed de Ana; checkpoint ausente → resposta de erro com a sugestão e nenhum `/prompt` recebido; render enfileira só o job `imagem` (D11)
  - Feito quando: testes passam, inclusive os de render já existentes

- [x] 4.4 Incluir `imagem_atualizada_em` no estado de render
  - Modelo: haiku
  - Cobre: midia-projeto — Prévia (versão por `atualizado_em`); telas-projeto — Storyboard (dados)
  - Ler antes: design.md D10; rota de estado de render (`grep -rn "estado-render" backend`); contrato do estado de render em compartilhado/contratos
  - Arquivos: backend/servidor.ts (ou arquivo da rota), compartilhado/contratos/render.ts, testes/servidor_f2.test.ts
  - Teste primeiro: com `cena_1/imagem.png` gravado, a cena 1 vem com `imagem: true` e `imagem_atualizada_em` numérico; cena sem imagem vem com `null`
  - Feito quando: teste passa e o esquema zod valida a resposta

## 5. Storyboard e thumbnails

- [x] 5.1 Recarregar o estado de imagem na store do projeto
  - Modelo: sonnet
  - Cobre: telas-projeto — Storyboard na etapa Render (troca sozinha ao concluir)
  - Ler antes: design.md D10; frontend/src/stores/projeto_atual.ts (change 2/3); frontend/src/stores/fila.ts
  - Arquivos: frontend/src/stores/projeto_atual.ts, frontend/src/api.ts, testes/ui/projeto_atual_imagem.test.ts (novo)
  - Teste primeiro: um `job_atualizado` concluído com `referencia` `imagem:<id>:cena_2` dispara uma recarga do estado de render e `imagem_cena(2).atualizado_em` muda; evento de outro projeto não recarrega
  - Feito quando: teste passa

- [x] 5.2 Criar o card de storyboard
  - Modelo: sonnet
  - Cobre: telas-projeto — Storyboard (grade com estados, re-gerar uma cena)
  - Ler antes: frontend/src/componentes/base/previa_midia.vue; frontend/src/componentes/base/progresso_job.vue (change 3); frontend/src/componentes/base/chip_status.vue
  - Arquivos: frontend/src/componentes/card_storyboard.vue (novo), testes/ui/card_storyboard.test.ts (novo)
  - Teste primeiro: com imagem → `previa_midia` com caminho `cena_<n>/imagem.png`; com job 40% → `progresso_job` com 40; sem nada → placeholder; botão "Re-gerar esta cena" com `aria-label` emite `regerar` com a ordem
  - Feito quando: teste passa

- [x] 5.3 Transformar a etapa Render em storyboard com seletor de checkpoint
  - Modelo: sonnet
  - Cobre: telas-projeto — Storyboard (grade, re-gerar) e Checkpoint na etapa Render
  - Ler antes: frontend/src/telas/projeto/etapa_render.vue (change 2/3); frontend/src/componentes/card_storyboard.vue; frontend/src/stores/projeto_atual.ts; trechos de render e modelos em frontend/src/api.ts
  - Arquivos: frontend/src/telas/projeto/etapa_render.vue, testes/ui/etapa_render.test.ts (novo ou existente)
  - Teste primeiro: 3 cenas → 3 `card_storyboard`; `regerar` da cena 2 chama a API de render da cena 2 uma vez; catálogo sem checkpoint instalado → aviso com link para Sistema › Modelos e botões desabilitados; trocar o seletor chama o PUT do projeto com `checkpoint`
  - Feito quando: teste passa e `npm run typecheck` sem erro (o print da tela fica na 5.3b)

- [x] 5.3b [MANUAL] Conferir o storyboard com API simulada e gravar o print
  - Modelo: usuário
  - Cobre: telas-projeto — Storyboard (verificação na tela)
  - Roteiro: 1) em um terminal `powershell`, rode `npm run dev` com a API simulada (a mesma usada nos testes de UI, sem ComfyUI); 2) abra um projeto de teste com 3 cenas e entre na etapa Render; 3) confira a grade de 3 cards, o seletor de checkpoint e o botão "Re-gerar esta cena"; 4) salve o print como `openspec/changes/imagem-real-por-cena/evidencias/5.3_storyboard_fake.png`; 5) responda ao agente "ok" ou descreva o que divergiu
  - O agente: antes de parar, roda `npm test` e `npm run typecheck`, informa o resultado e o roteiro; depois para e pede a confirmação do usuário sem abrir o app

- [x] 5.4 Mostrar a thumbnail no card da etapa Cenas
  - Modelo: haiku
  - Cobre: telas-projeto — Thumbnail no card da etapa Cenas
  - Ler antes: frontend/src/componentes/card_cena.vue; frontend/src/telas/projeto/etapa_cenas.vue (change 2); frontend/src/componentes/base/previa_midia.vue
  - Arquivos: frontend/src/componentes/card_cena.vue, frontend/src/telas/projeto/etapa_cenas.vue, testes/ui/card_cena.test.ts (novo)
  - Teste primeiro: card com `imagem_atualizada_em` → `<img>` da rota de mídia; sem → placeholder; ordem, descrição e seed continuam visíveis
  - Feito quando: teste passa

## 6. Verificação

- [x] 6.1 [MANUAL] Gerar 2 cenas reais no ComfyUI e registrar o storyboard
  - Herdado da `executor-jobs` (4.7b e 5.1b): durante a geração real, conferir na etapa Render o progresso por cena (porcentagem e etapa "Gerando imagem") e cancelar uma cena em execução (o job vira "Cancelado" e o ComfyUI recebe `/interrupt`); prints `evidencias/progresso_render.png` e `evidencias/cancelar_render.png`.
  - Modelo: usuário
  - Cobre: render-comfyui — Imagem real gerada pelo ComfyUI; telas-projeto — Storyboard com imagens reais; modelos-peso — Download real visível
  - Ler antes: design.md D1, D8, D11; testes/fixtures/comfyui_nos_core.json
  - Arquivos: openspec/changes/imagem-real-por-cena/evidencias/ (prints e PNGs), testes/fixtures/comfyui_nos_core.json (só se divergir do real)
  - Pré-requisitos (usuário): ComfyUI e Python com torch CUDA instalados (Sistema); cerca de 7 GB livres em disco para o checkpoint, mais 1 GB de folga; GPU com ao menos 8 GB de VRAM livre
  - Roteiro: 1) no `powershell`, rode `ollama ps`; se houver modelo carregado, descarregue-o você mesmo com `ollama stop <modelo>` (o agente nunca faz isso, pois derrubaria a própria sessão) e confira a VRAM livre com `nvidia-smi`; 2) na raiz do projeto, rode `npm run dev` e deixe o backend abrir o ComfyUI em `localhost:8188`; 3) em Sistema › Modelos, instale o checkpoint SDXL (download de cerca de 7 GB) e salve os prints `evidencias/6.1_modelos_baixando.png` e `evidencias/6.1_modelos_instalado.png`; se já estiver presente, só confira o tamanho; 4) rode `curl -s localhost:8188/object_info > object_info.json` e avise o agente se entradas obrigatórias ou tipos divergirem da fixture; 5) crie um projeto de teste com 2 cenas e a personagem Ana citada nas duas; 6) na etapa Render, clique "Renderizar tudo", acompanhe o progresso e anote o tempo por cena; 7) salve o print `evidencias/6.1_storyboard_real.png` com as 2 imagens e copie `cena_1/imagem.png` e `cena_2/imagem.png` para `evidencias/`
  - O agente: antes de parar, roda `npm test` e `npm run typecheck` e confere que o workflow e a fixture estão coerentes; mostra o roteiro e para, pedindo ao usuário o resultado (tempos por cena, divergências do `object_info`, prints salvos). Só depois ajusta a fixture e o workflow se houver divergência e registra no fim desta tarefa os comandos rodados e o tempo por cena
  - Feito quando: os dois PNGs existem, são imagens SDXL distintas de 1344×768 e aparecem no print do storyboard; falha de VRAM ou de nó vira correção antes de marcar

- [x] 6.2 Rodar a suíte e o typecheck
  - Modelo: haiku
  - Cobre: todos os cenários desta change (parte automática)
  - Ler antes: specs/*/spec.md desta change (só os títulos dos cenários, com `grep -n "#### Scenario"`)
  - Arquivos: nenhum
  - Teste primeiro: `npm test` e `npm run typecheck` sem falha
  - Feito quando: suíte e typecheck verdes; falhas corrigidas antes de seguir

- [x] 6.2b [MANUAL] Conferir os cenários de tela e gravar os prints finais
  - Modelo: usuário
  - Cobre: todos os cenários `(verificação na tela)` desta change
  - Roteiro: 1) no `powershell`, rode `npm run dev`; 2) abra o projeto de teste da 6.1 na etapa Cenas e confira a thumbnail real em cada card, com ordem, descrição e seed visíveis; 3) salve o print `openspec/changes/imagem-real-por-cena/evidencias/6.2_cenas_thumb.png`; 4) confira que existem em `evidencias/` os prints `1.5_modelos.png`, `5.3_storyboard_fake.png` e os da 6.1; 5) responda ao agente "ok" ou descreva o que falta
  - O agente: antes de parar, confirma com `ls` quais arquivos de `evidencias/` já existem e lista os que faltam; depois para e pede a confirmação do usuário sem abrir o app
  - Feito quando: cada cenário `(verificação na tela)` tem print em evidencias/ (1.5, 5.3, 6.1) e a etapa Cenas com thumbnail real em `6.2_cenas_thumb.png`

> Verificação manual parcial (2026-11-20), por Claude no renderer (Vite :5199) com a API real e o ComfyUI desligado:
> - 1.5b OK: seção Modelos na tela Sistema com "Stable Diffusion XL Base 1.0 · 6.5 GB · ausente" e botão Instalar (`evidencias/1.5_modelos.jpg`).
> - 5.3b OK com a API real (não simulada): storyboard em grade com 5 cards "Sem imagem ainda", aviso "Nenhum checkpoint instalado" com link para Sistema › Modelos e botões desabilitados (`evidencias/5.3_storyboard.jpg`). Detalhe visual: o seletor de checkpoint vazio aparece sem rótulo.
> - 6.1 e 6.2b PENDENTES: exigem baixar o checkpoint SDXL (cerca de 6,5 GB) e rodar o ComfyUI real; aguardam autorização do usuário.
> - Achado fora do escopo, registrado como tarefas 1.0a e 1.0b da change `voz-e-montagem-na-tela`: a síntese real do Kokoro nunca funcionou (pesos procurados só na raiz de `pesos/`, `lang_code="pt"` inválido e áudio dos `Result` do kokoro 0.9.4 descartado).

> Verificação real (2026-11-20), por Claude com autorização do usuário: API com auto-início do ComfyUI (CUDA, RTX 5070 Ti) e renderer no Vite :5199.
> - Download do SDXL pela seção Modelos: 6.938.078.334 bytes a cerca de 27 MB/s (~4 min), sha256 conferido, estado "instalado"; o ComfyUI lista `sd_xl_base_1.0.safetensors` (`evidencias/6.1_modelos_baixando.jpg`).
> - `object_info` real comparado com `testes/fixtures/comfyui_nos_core.json`: os 7 nós têm as mesmas entradas obrigatórias; fixture mantida.
> - "Renderizar tudo" no projeto "teste sem conflito" (5 cenas, sem personagens): cerca de 10 s por cena; progresso por cena com "Gerando imagem" (`evidencias/progresso_render.jpg`); a cena 3 foi cancelada em execução e ficou `interrompido` com `cancelado_em`, sem arquivo, e a cena 4 começou em seguida (`evidencias/cancelar_render.jpg`); as cenas 1, 2, 4 e 5 geraram PNG 1344×768 distintos (`evidencias/6.1_storyboard_real.jpg`, `cena_1_imagem.png`, `cena_2_imagem.png`). Cobre também 4.7b e 5.1b herdadas da `executor-jobs`.
> - Desvio: usado o projeto existente, sem a personagem "Ana"; a consistência de personagem fica para a verificação da change `projetos-e-cast`.
> - Achados para as próximas changes: (a) o prompt em pt-BR tem baixa aderência no SDXL (cena 2 virou um deserto) → tarefa 3.2b nova em `projetos-e-cast`; (b) o card da cena cancelada não mostra "Cancelado", só volta a "Sem imagem ainda"; (c) o dock de jobs sobrepõe a última linha do conteúdo; (d) o seletor de checkpoint aparece vazio quando o projeto tem `checkpoint` nulo (o render usa o primeiro instalado).
