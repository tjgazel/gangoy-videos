# Tasks

Pressupõe as changes 1 a 5 aplicadas. Onde o trecho a ler vem delas, a tarefa cita o arquivo
e uma âncora de `grep` em vez de linhas. Decisões: `design.md` (D1 a D14).

> **Execução com modelo local.** O campo `Modelo` indica a dificuldade: `haiku` = simples,
> `sonnet` = média, `opus` = complexa. Com um único modelo local, execute na ordem, uma tarefa
> por vez. Tarefas marcadas **[MANUAL]** param o agente: ele avisa o usuário, mostra o roteiro
> e só segue quando o usuário confirmar o resultado. Nunca rode `ollama stop`.

## 1. Voz: backend

- [x] 1.0a Corrigir a detecção de pesos e o idioma no `sintetizar.py`
  - Modelo: sonnet
  - Cobre: voz-tts — síntese real com Kokoro (achado na verificação da change `imagem-real-por-cena`, 2026-11-20)
  - Ler antes: ferramentas/tts/sintetizar.py:28-130, testes/pytest/test_sintetizar.py, `ferramentas/python/python.exe -c "from kokoro.pipeline import LANG_CODES, ALIASES; print(LANG_CODES, ALIASES)"`
  - Arquivos: ferramentas/tts/sintetizar.py, testes/pytest/test_sintetizar.py
  - Contexto: o instalador grava o modelo em `ferramentas/kokoro/pesos/onnx/model.onnx`, mas `_motor_disponivel` só procura `pesos/*.onnx` (sem recursão), então a síntese responde "pesos não encontrados" enquanto o painel diz "ok". Além disso `KPipeline(lang_code="pt")` não é código válido no kokoro 0.9.4 (pt-BR é `"p"`).
  - Teste primeiro: `test_motor_disponivel_em_subpasta` (cria `tmp/pesos/onnx/model.onnx` → `_motor_disponivel` True); `test_codigo_idioma_pt_br` (a constante usada no `KPipeline` é `"p"`) — ajustado por D15: a constante `IDIOMA_PT_BR` é o código espeak `"pt-br"` (a síntese não usa mais o `KPipeline`)
  - Feito quando: os dois testes pytest passam (`ferramentas/python/python.exe -m pytest testes/pytest -q`) e `npm test` continua verde

- [x] 1.0b Ler o áudio dos `Result` do kokoro 0.9.4 e fixar a origem do modelo
  - Modelo: opus
  - Cobre: voz-tts — síntese real com Kokoro
  - Ler antes: ferramentas/tts/sintetizar.py:86-130, `ferramentas/python/python.exe -c "import inspect,kokoro.pipeline as p; print(inspect.getsource(p.KPipeline.Result))"`, backend/modulos/instalar_kokoro.ts
  - Arquivos: ferramentas/tts/sintetizar.py, backend/modulos/instalar_kokoro.ts (só se a origem do modelo mudar), testes/pytest/test_sintetizar.py
  - Contexto: o laço trata cada bloco como tupla `(audio, meta)`, mas o kokoro 0.9.4 entrega objetos `KPipeline.Result` (graphemes, phonemes, audio); o áudio é descartado e o WAV sai vazio. O `KPipeline` carrega o modelo PyTorch do Hugging Face (`hexgrad/Kokoro-82M`), não o ONNX baixado: decida e registre no design se o instalador passa a baixar o `.pth` e as vozes para `pesos/` (e o pipeline usa `repo_id`/caminho local, sem rede na síntese) ou se a síntese troca para `kokoro-onnx`.
  - Dica: extraia `audio = getattr(bloco, "audio", None)` (tensor → `.cpu().numpy()`), ignore blocos sem áudio; taxa fixa 24000; falhe com `ok:false` se o total de amostras for zero, em vez de gravar WAV vazio.
  - Teste primeiro: pytest com um `KPipeline` falso que devolve 2 objetos com `.audio` (arrays numpy) → WAV com a soma das amostras; pipeline sem áudio → `ok:false` em pt-BR
  - Feito quando: pytest e `npm test` verdes; com os pesos instalados, `POST /api/voz/<id>/cena/1` gera `cena_1/audio.wav` não vazio (passo reproduzível anotado aqui)
  - Decisão (D15): síntese pelo `model.onnx` local via `kokoro_onnx` na CPU, voz do `.bin` `(N,1,256)`, G2P espeak `pt-br`, WAV pelo `wave`; `instalar_kokoro.ts` inalterado. Testes unitários com fakes (`_gerar_audio` trocado por monkeypatch). O Python embutido não tem pytest: rode `python -m pytest testes/pytest -q` (Python do sistema, com numpy).
  - Teste manual (2026-11-20, `pf_dora`): `echo '{"acao":"sintetizar","texto":"Olá, este é um teste de voz em português.","voz":"pf_dora","saida":"D:/Projects/gangoy-videos/ferramentas/.saida_tmp/teste_kokoro/teste.wav","pesos":"D:/Projects/gangoy-videos/ferramentas/kokoro/pesos"}' | ferramentas/python/python.exe ferramentas/tts/sintetizar.py` → `{"ok": true}` em ~3 s, WAV 270380 bytes, 24 kHz mono, 135168 amostras = 5,63 s, pico 25974; arquivo apagado depois. Pela rota `POST /api/voz/...` não foi testado nesta tarefa (o pedido foi o teste direto do script).

- [x] 1.1 Aceitar `{ cenas?: number[] }` na síntese de voz
  - Modelo: sonnet
  - Cobre: voz-tts — Síntese de cenas selecionadas (Só as cenas pedidas; Cena inexistente)
  - Ler antes: rota `POST /api/voz/:id` (grep `'/api/voz/:id'` em `backend/`), `compartilhado/contratos/` (o arquivo de voz, se existir), `backend/contratos/validar.ts:1-35`, `testes/rotas_voz.test.ts:1-60`, design.md D3
  - Arquivos: arquivo da rota de voz, `compartilhado/contratos/voz.ts` (novo ou existente), `testes/rotas_voz_cenas.test.ts` (novo)
  - Teste primeiro: `sintetiza_so_cenas_pedidas` (corpo `{cenas:[2]}` em projeto de 3 cenas → 202 e `jobs` com 1 item de `referencia` `voz:<id>:cena_2`); `cena_inexistente_400` (`{cenas:[9]}` → 400 pt-BR e nenhum job criado); sem corpo → 3 jobs
  - Feito quando: os 3 testes passam e `testes/rotas_voz.test.ts` continua verde

- [x] 1.2 Devolver `atualizado_em` no estado de voz por cena
  - Modelo: haiku
  - Cobre: voz-tts — Data do áudio por cena (Data presente)
  - Ler antes: rota `GET /api/voz/:id/estado` (grep `'/api/voz/:id/estado'`), `compartilhado/contratos/voz.ts`, `testes/rotas_voz.test.ts:1-60`
  - Arquivos: arquivo da rota de voz, `compartilhado/contratos/voz.ts`, `testes/rotas_voz.test.ts`
  - Teste primeiro: `estado_traz_atualizado_em` (cena 1 com `audio.wav` → string ISO igual ao `mtime`; cena 2 sem áudio → `null`)
  - Feito quando: teste passa; o tipo do frontend vem de `z.infer` do contrato

## 2. Voz: frontend

- [x] 2.1 Tocar áudio no `previa_midia` (e servir `.wav`)
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de voz (Ouvir a voz de uma cena)
  - Ler antes: `frontend/src/componentes/base/previa_midia.vue`, rota de mídia (grep `'/api/midia'` em `backend/`), design.md D4
  - Arquivos: `frontend/src/componentes/base/previa_midia.vue`, arquivo da rota de mídia (só se `.wav` não for aceito), `testes/ui/previa_midia_audio.test.ts` (novo), teste da rota de mídia (só se alterada)
  - Teste primeiro: `renderiza_audio_controls` (prop `tipo="audio"` → `<audio controls preload="none">` com o `src` recebido); se a rota mudar, `midia_serve_wav` (GET de `cena_1/audio.wav` → 200 e `content-type` `audio/wav`)
  - Feito quando: testes passam; se já houver suporte a áudio, a tarefa só adiciona o teste

- [x] 2.2 Criar `voz_config.vue` com rollback correto
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de voz (Configuração de modo e vozes; Rollback ao falhar o salvamento)
  - Ler antes: `frontend/src/telas/voz_projeto.vue:62-122` (template da configuração) e `:330-400` (salvamento com o bug em 349/365), design.md D1 e D2
  - Arquivos: `frontend/src/componentes/voz/voz_config.vue` (novo), `testes/ui/voz_config.test.ts` (novo)
  - Teste primeiro: `rollback_modo_em_erro` (função `salvar` rejeita → o rádio volta para "narrado" e aparece alerta com a mensagem); `rollback_voz_narrador_em_erro`; `mostra_voz_por_personagem_no_modo_personagens`
  - Feito quando: testes passam; o componente recebe a função de salvar por prop (ou emite e aguarda promessa), sem `fetch` direto

- [x] 2.3 Criar `voz_cena_linha.vue`
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de voz (Ouvir a voz de uma cena; Síntese com progresso por cena)
  - Ler antes: `frontend/src/telas/voz_projeto.vue:124-200` (lista de cenas atual), `frontend/src/componentes/base/progresso_job.vue`, `frontend/src/componentes/base/previa_midia.vue`, design.md D4
  - Arquivos: `frontend/src/componentes/voz/voz_cena_linha.vue` (novo), `testes/ui/voz_cena_linha.test.ts` (novo)
  - Teste primeiro: `mostra_texto_e_falante`; `player_com_cache_busting` (com `atualizado_em` → `previa_midia` com `src` terminando em `audio.wav?v=<atualizado_em>`); `sem_audio_sem_player`; `emite_sintetizar` ao clicar em "Sintetizar esta cena"; `progresso_job` visível com job executando
  - Feito quando: testes passam

- [x] 2.4 Recompor `etapa_voz.vue` com "Sintetizar pendentes"
  - Modelo: sonnet
  - Cobre: telas-projeto — Tela de voz (Sintetizar pendentes envia só as cenas pendentes; Síntese com progresso por cena)
  - Ler antes: `frontend/src/telas/projeto/etapa_voz.vue`, `frontend/src/stores/projeto_atual.ts` (getters de job por cena), funções de voz em `frontend/src/api.ts` (grep `voz`), design.md D1 e D3
  - Arquivos: `frontend/src/telas/projeto/etapa_voz.vue`, `frontend/src/api.ts`, `testes/ui/etapa_voz.test.ts` (novo)
  - Teste primeiro: `sintetizar_pendentes_envia_so_pendentes` (cenas 1 e 3 com áudio, 2 sem → API chamada com `{cenas:[2]}`); `botao_desabilitado_sem_pendentes`; `cena_com_erro_conta_como_pendente`
  - Feito quando: testes passam e `npm run typecheck` passa (o print fica na 2.4b)

- [x] 2.4b [MANUAL] Conferir a tela de voz e tirar o print
  - Conferido em 2026-11-20 no navegador embutido (Vite + API, workspace real): "Sintetizar pendentes" gerou as 5 vozes com o Kokoro real (cerca de 2 s por cena, 3,5 a 4,1 s de áudio), progresso por cena no card e no dock, players tocando. Print: `evidencias/voz_etapa.jpg`. Ajustes feitos na conferência: texto da fala sem truncar e alerta com mensagem e sugestão quando o job da cena falha.
  - Modelo: usuário
  - Cobre: telas-projeto — Tela de voz (verificação na tela)
  - Roteiro: 1) em um terminal `powershell`, na raiz do projeto, rode `npm run dev` e abra o app Electron; 2) abra um projeto com 2 ou mais cenas, etapa Voz; 3) deixe uma cena com áudio (player visível) e dispare "Sintetizar pendentes" para outra, para aparecer o progresso nela; 4) confira que o player toca e que o progresso aparece só na cena pendente; 5) salve o print como `openspec/changes/voz-e-montagem-na-tela/evidencias/voz_etapa.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que a 2.4 passou, avisa o usuário, mostra o roteiro e para. Só segue quando o usuário confirmar o resultado e o print.

- [x] 2.5 Remover `voz_projeto.vue`
  - Modelo: haiku
  - Cobre: telas-projeto — Tela de voz (consolidação em componentes)
  - Ler antes: `grep -rn "voz_projeto" frontend/ testes/`
  - Arquivos: `frontend/src/telas/voz_projeto.vue` (remover), `frontend/src/router.ts`, arquivos que ainda a importam
  - Teste primeiro: `grep -rn "voz_projeto" frontend/ testes/` não acha nada (rodar antes para listar, depois para confirmar)
  - Feito quando: grep vazio, `npm run typecheck` e `npm test` verdes

## 3. Export: backend

- [x] 3.1 Corrigir a lista do concat e uniformizar o áudio do mux
  - Modelo: sonnet
  - Cobre: export-video — Lista do concat portável (Lista sem CRLF); Exportação de MP4 final (Exportação com todos os clipes e áudio)
  - Ler antes: `backend/modulos/job_exportar.ts` (inteiro, cerca de 150 linhas), `testes/job_exportar.test.ts:1-60` e `:98-160`, design.md D7
  - Arquivos: `backend/modulos/job_exportar.ts`, `testes/job_exportar.test.ts`
  - Teste primeiro: `lista_sem_crlf` (lista de 3 cenas sem `\r`, 3 linhas `file 'cena_N/completo.mp4'` em ordem); `mux_forca_48k_estereo` (args do ffmpeg fake nos dois ramos contêm `-ar 48000 -ac 2 -c:a aac`)
  - Feito quando: testes novos e antigos de `job_exportar` passam

- [x] 3.2 Criar `montagem.ts` com as regras puras
  - Modelo: sonnet
  - Cobre: export-video — Exportação de MP4 final (Cena sem vídeo; Cena com fala e sem áudio; Cena sem áudio F4); Estado da montagem (Final desatualizado)
  - Ler antes: `backend/modulos/job_sintetizar_voz.ts:80-92` (regra do texto falado), `backend/contratos/validar.ts:1-15` (`ProblemaContrato`), design.md D5, D6 e D12
  - Arquivos: `backend/modulos/montagem.ts` (novo), `testes/montagem.test.ts` (novo)
  - Teste primeiro: `audio_exigido` (texto vazio/espaços → false; `texto_fala` null com `descricao` → true); `validar_montagem_lista_faltas` (`[{campo:'cena_2',mensagem:'sem video.mp4'},{campo:'cena_3',mensagem:'sem audio.wav'}]`); `estado_final_desatualizado` (com `utimesSync`: final mais velho que um `audio.wav` → `desatualizado:true`; mais novo → false; ausente → `presente:false`)
  - Feito quando: testes passam, sem dependência de ffmpeg

- [x] 3.3 Pré-validar na rota de export antes de enfileirar
  - Modelo: sonnet
  - Cobre: export-video — Exportação de MP4 final (Cena sem vídeo F2/F4; Cena com fala e sem áudio)
  - Ler antes: rota `POST /api/exportar/:id` (grep `'/api/exportar'`), a classe `ErroOperacional` (grep `class ErroOperacional`), `backend/modulos/montagem.ts`, design.md D6
  - Arquivos: arquivo da rota de export, `backend/modulos/job_exportar.ts` (remover a checagem antiga de `faltantes` e revalidar no início do job), `testes/rotas_exportar.test.ts` (novo)
  - Teste primeiro: `export_recusa_com_problemas` (cena 2 sem vídeo e cena 3 com fala sem áudio → 422 `{erro, sugestao, problemas}` com 2 itens e nenhum job criado); `export_aceito_202` (tudo presente → 202 com `referencia` `export:<id>:final`)
  - Feito quando: testes passam e `npm test` continua verde

- [x] 3.4a Gravar o final de forma atômica
  - Modelo: sonnet
  - Ajuste: com `com_saida_temporaria`, o ffmpeg grava em `ferramentas/.saida_tmp/<uuid>/video_final.mp4` e o Node move; testes verificam isso em vez de `video_final.tmp.mp4`.
  - Cobre: export-video — Exportação de MP4 final (gravação atômica; falha preserva o final anterior)
  - Ler antes: `backend/modulos/job_exportar.ts` (inteiro), `testes/job_exportar.test.ts:1-60`, design.md D8
  - Arquivos: `backend/modulos/job_exportar.ts`, `testes/job_exportar.test.ts`
  - Teste primeiro: `grava_tmp_e_renomeia` (ffmpeg fake cria `video_final.tmp.mp4` → depois existe `video_final.mp4` e o `.tmp` não existe mais); `falha_preserva_final_anterior` (já existe `video_final.mp4` com o texto "antigo", fake sai com erro → o arquivo continua com "antigo" e o `.tmp` é removido)
  - Feito quando: testes passam

- [x] 3.4b Sondar a duração e gravar `video_final.json`
  - Modelo: sonnet
  - Cobre: export-video — Metadados do vídeo final (Metadados gravados)
  - Ler antes: `backend/modulos/executar_ffmpeg.ts` (inteiro), `backend/modulos/ferramentas.ts` (grep `ffmpeg_binario`), `backend/modulos/job_exportar.ts` (trecho após o rename), design.md D9
  - Arquivos: `backend/modulos/executar_ffmpeg.ts` (adicionar `sondar_duracao`, a sonda ffprobe, reaproveitando o `execFile` com `signal` da change 5), `backend/modulos/job_exportar.ts`, `testes/job_exportar.test.ts`
  - Teste primeiro: `grava_video_final_json` (sonda fake devolve 7.5 → `video_final.json` com `{duracao_s:7.5, tamanho_bytes: tamanho real do arquivo, criado_em: string ISO}`); `sem_ffprobe_duracao_null` (sonda lança "ENOENT" → `duracao_s` é `null` e o export termina com sucesso)
  - Feito quando: testes passam

- [x] 3.4c Relatar progresso por etapa e repassar o cancelamento
  - Modelo: sonnet
  - Cobre: export-video — Progresso da exportação (Progresso por etapa)
  - Ler antes: `backend/modulos/job_exportar.ts`, a interface do executor de jobs (grep `reportar\|AbortSignal` em `backend/modulos/`), design.md D10
  - Arquivos: `backend/modulos/job_exportar.ts`, `testes/job_exportar.test.ts`
  - Dica: total de passos = N cenas + 1 (concat/mux final); após cada passo concluído chame `reportar(Math.round(100 * feitos / total))`; o último relato é 100 só depois do rename. Repasse o `signal` recebido do executor a cada chamada do ffmpeg e da sonda.
  - Teste primeiro: `progresso_cresce_ate_100` (3 cenas → 4 relatos estritamente crescentes, o último igual a 100); `cancelar_repassa_signal` (o fake do ffmpeg recebe o mesmo `AbortSignal` passado ao job)
  - Feito quando: testes passam

- [x] 3.5a Montar os insumos do export real (lavfi)
  - Modelo: sonnet
  - Cobre: export-video — Exportação de MP4 final (Export real com ffmpeg: preparação)
  - Ler antes: `backend/modulos/ferramentas.ts` (grep `ffmpeg_binario`), `testes/job_exportar.test.ts:1-60` (como montar a pasta de um projeto de teste)
  - Arquivos: `testes/auxiliares/ffmpeg_real.ts` (novo), `testes/export_ffmpeg_real.test.ts` (novo)
  - Teste primeiro: `describe.skipIf(!ffmpeg)` com `gera_insumos`: o auxiliar cria, em pasta temporária, 2 clipes `testsrc` de 2 s (h264, mesmo tamanho, `cena_N/completo.mp4`) e 1 `sine` 24 kHz mono como `audio.wav`; asserção: os 3 arquivos existem e têm tamanho maior que 0
  - Feito quando: o teste passa com ffmpeg instalado (CPU, sem GPU) e aparece como pulado sem ffmpeg no PATH

- [x] 3.5b Rodar o export real e conferir com ffprobe
  - Modelo: sonnet
  - Cobre: export-video — Exportação de MP4 final (Export real com ffmpeg)
  - Ler antes: `backend/modulos/job_exportar.ts` (assinatura de `executar_exportar`), `testes/auxiliares/ffmpeg_real.ts`
  - Arquivos: `testes/export_ffmpeg_real.test.ts`
  - Teste primeiro: `export_real_tem_video_e_audio` (dentro do mesmo `describe.skipIf(!ffmpeg)`): roda o export real sobre os insumos da 3.5a; `ffprobe` do final mostra uma faixa de vídeo e uma de áudio e duração 4 s ± 0,2
  - Feito quando: passa nesta máquina com ffmpeg instalado e aparece como pulado ao rodar com o PATH sem ffmpeg

## 4. Montagem: API e pipeline

- [x] 4.1 Criar `GET /api/projetos/:id/montagem`
  - Modelo: sonnet
  - Cobre: export-video — Estado da montagem (Final desatualizado; Projeto inexistente)
  - Ler antes: `backend/modulos/montagem.ts`, a rota de estado-render (grep `'estado-render'`) como modelo, `compartilhado/contratos/` (um contrato existente como modelo), design.md D13
  - Arquivos: `compartilhado/contratos/montagem.ts` (novo), arquivo de rotas de projeto ou de export, `backend/modulos/montagem.ts` (cache da sonda), `testes/rotas_montagem.test.ts` (novo)
  - Teste primeiro: `montagem_lista_cenas` (3 cenas com `ordem`, `video`, `duracao_s` da sonda fake, `audio`, `audio_exigido`, `miniatura` `/api/midia/<id>/cena_N/imagem.png`); `final_com_metadados` (lê `video_final.json`); `final_desatualizado`; `projeto_inexistente_404`; resposta válida no esquema zod
  - Feito quando: testes passam

- [x] 4.2 Regra da etapa `montagem` na pipeline
  - Modelo: sonnet
  - Cobre: pipeline-producao — Prontidão da etapa montagem (Final atualizado; Final desatualizado)
  - Ler antes: `backend/modulos/servico_estado_projeto.ts` (trecho da etapa `montagem`, grep `montagem`), seu teste existente, `backend/modulos/montagem.ts` (`estado_final`)
  - Arquivos: `backend/modulos/servico_estado_projeto.ts`, teste existente do serviço de estado
  - Teste primeiro: `montagem_pronta_com_final_novo`; `montagem_desatualizada` (`estado:'pendente'`, `motivo:'desatualizado — exporte de novo'`); `montagem_bloqueada_sem_render` continua valendo
  - Feito quando: testes passam

## 5. Abrir pasta (Electron)

- [x] 5.1 Validar caminho dentro do workspace
  - Modelo: sonnet
  - Cobre: shell-workspace — Abrir pasta restrita ao workspace (Caminho dentro do workspace; Caminho fora do workspace)
  - Ler antes: `app/main/index.ts:1-69`, design.md D14
  - Arquivos: `app/main/abrir_pasta.ts` (novo, sem importar `electron`), `testes/abrir_pasta.test.ts` (novo)
  - Teste primeiro: `aceita_arquivo_no_workspace` (→ pasta que o contém); `aceita_pasta_no_workspace`; `recusa_ponto_ponto`; `recusa_prefixo_parecido` (`<ws>2/x`); `recusa_outro_disco`; `recusa_relativo`; `ignora_maiusculas_no_win32`
  - Feito quando: testes passam

- [x] 5.2 Expor `abrir_pasta` no preload e tratar no main
  - Modelo: sonnet
  - Cobre: shell-workspace — Abrir pasta restrita ao workspace (Abrir pelo app)
  - Ler antes: `app/main/index.ts:1-69`, `app/preload/index.ts`, `app/main/abrir_pasta.ts`, a declaração de `window.gangoy` no frontend (grep `gangoy` em `frontend/src`)
  - Arquivos: `app/main/index.ts`, `app/preload/index.ts`, `app/main/abrir_pasta.ts` (função que busca o workspace em `GET /api/workspace` com `fetch` injetável), declaração de tipos do `window.gangoy`, `testes/abrir_pasta.test.ts`
  - Teste primeiro: `abrir_usa_workspace_da_api` (fetch fake devolve o workspace, `abrir` fake recebe a pasta validada); `recusa_sem_chamar_abrir` (caminho fora → `{ok:false, erro}` e `abrir` não chamado)
  - Feito quando: testes e `npm run typecheck` passam (o clique real é conferido na 7.1)

## 6. Montagem: frontend

- [x] 6.1 Timeline horizontal dos clipes
  - Modelo: sonnet
  - Cobre: telas-projeto — Timeline da etapa Montagem (Timeline com clipes)
  - Ler antes: `compartilhado/contratos/montagem.ts`, `frontend/src/componentes/base/previa_midia.vue`, `frontend/src/api.ts` (padrão de `request`), design.md D13
  - Arquivos: `frontend/src/api.ts` (`obter_montagem`, `exportar`), `frontend/src/componentes/montagem/montagem_timeline.vue` (novo), `testes/ui/montagem_timeline.test.ts` (novo)
  - Teste primeiro: `timeline_em_ordem_com_duracao` (3 itens, texto "4,0 s"); `indicador_audio_ausente_na_cena_2`; `cena_sem_clipe_marcada_faltante`; `aria_label_no_indicador`
  - Feito quando: testes passam

- [x] 6.2 Painel do vídeo final
  - Modelo: sonnet
  - Cobre: telas-projeto — Exportar na etapa Montagem (Export concluído); Botão Abrir pasta do vídeo final (Botão conforme o ambiente)
  - Ler antes: `compartilhado/contratos/montagem.ts`, `frontend/src/componentes/base/previa_midia.vue`, design.md D14
  - Arquivos: `frontend/src/componentes/montagem/montagem_final.vue` (novo), `testes/ui/montagem_final.test.ts` (novo)
  - Teste primeiro: `mostra_player_caminho_tamanho_duracao` (tamanho formatado "12,3 MB", caminho em fonte mono); `aviso_desatualizado`; `abrir_pasta_visivel_com_ponte` (stub `window.gangoy.abrir_pasta` chamado com o caminho); `abrir_pasta_oculto_sem_ponte`
  - Feito quando: testes passam

- [x] 6.3 Montar `etapa_montagem.vue` com Exportar e progresso
  - Modelo: sonnet
  - Cobre: telas-projeto — Exportar na etapa Montagem (Export recusado; Export concluído); Timeline da etapa Montagem (Timeline na tela)
  - Ler antes: `frontend/src/telas/projeto/etapa_montagem.vue` (placeholder da change 2, se houver), `frontend/src/stores/projeto_atual.ts` (job por `referencia`), `frontend/src/componentes/base/progresso_job.vue`, `frontend/src/componentes/base/estado_tela.vue`
  - Arquivos: `frontend/src/telas/projeto/etapa_montagem.vue` (novo ou existente), `testes/ui/etapa_montagem.test.ts` (novo), `frontend/src/router.ts` (só se a rota não existir)
  - Teste primeiro: `export_recusado_lista_problemas` (422 com 2 problemas → lista "Cena 2 — sem video.mp4", botão ativo); `progresso_durante_export` (job `export:<id>:final` executando → `progresso_job` visível, botão desabilitado); `concluido_recarrega_e_mostra_final`
  - Feito quando: testes passam e `npm run typecheck` passa (o print fica na 6.3b)

- [x] 6.3b [MANUAL] Conferir a timeline da montagem e tirar o print
  - Conferido em 2026-11-20 no navegador embutido com o projeto real de 5 cenas: timeline em ordem, miniatura, "5,0 s" e indicador de áudio por cena. Print: `evidencias/montagem_timeline.jpg`.
  - Modelo: usuário
  - Cobre: telas-projeto — Timeline da etapa Montagem (verificação na tela)
  - Roteiro: 1) em um terminal `powershell`, na raiz do projeto, rode `npm run dev` e abra o app Electron; 2) abra um projeto com 3 cenas e vá à etapa Montagem; 3) confira a timeline horizontal em ordem, com duração por clipe e o indicador de áudio ausente quando houver; 4) salve o print como `openspec/changes/voz-e-montagem-na-tela/evidencias/montagem_timeline.png`.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que a 6.3 passou, avisa o usuário, mostra o roteiro e para. Só segue quando o usuário confirmar o resultado e o print.

## 7. Verificação

- [x] 7.1 [MANUAL] Exportar um projeto real e assistir no app
  - Conferido em 2026-11-20 no navegador embutido (Vite + API, workspace real, projeto de 5 cenas com imagem SDXL, Ken Burns e voz Kokoro reais): export com progresso "Cena 1 de 5" (`evidencias/export_progresso.jpg`); final tocando no player (`evidencias/video_final_player.jpg`); re-síntese da cena 1 mostrou o aviso de desatualizado (`evidencias/montagem_desatualizada.jpg`; ajuste feito: a etapa recarrega quando a pipeline muda). ffprobe: h264 1280x720 + aac 48 kHz estéreo, 25,02 s, pico -4,8 dB. "Abrir pasta" conferido pelo usuário no app Electron depois da change `permissao-na-origem` (`evidencias/abrir_pasta.webp`).
  - Modelo: usuário
  - Cobre: telas-projeto — Assistir o vídeo final; Timeline na tela; Ouvir a voz de uma cena; shell-workspace — Abrir pelo app; pipeline-producao — Aviso no stepper; export-video — Progresso da exportação (F2)
  - Ler antes: este tasks.md, design.md D8 a D14
  - Arquivos: `openspec/changes/voz-e-montagem-na-tela/evidencias/` (prints)
  - Roteiro: 1) com o ComfyUI real e a GPU livre, gere as imagens das cenas de um projeto de 2 ou 3 cenas (o modelo local deve estar parado nesse momento); 2) em um terminal `powershell`, na raiz, rode `npm run dev` e abra o app Electron; 3) gere o Ken Burns e a voz Kokoro das cenas; 4) na etapa Montagem clique em Exportar e salve o print `evidencias/export_progresso.png` com a barra em andamento; 5) ao terminar, dê play no player e salve `evidencias/video_final_player.png` (vídeo tocando, com áudio audível); 6) clique em "Abrir pasta" e salve `evidencias/abrir_pasta.png` com o Explorer aberto; 7) re-sintetize a voz de uma cena e salve `evidencias/montagem_desatualizada.png` com o aviso de final desatualizado; 8) rode `ffprobe -v error -show_entries format=duration:stream=codec_type <video_final.mp4>` e anote duração e faixas no resumo.
  - O agente: roda `npm test` e `npm run typecheck`, confirma que as tarefas 2.x a 6.x estão verdes, avisa o usuário, mostra o roteiro e para. Não roda `ollama stop` nem nada que use a GPU. Só segue quando o usuário confirmar os 4 prints e o resultado do `ffprobe`.
  - Feito quando: projeto de 2 ou 3 cenas com imagem real + Ken Burns + voz Kokoro exportado pela etapa Montagem no app Electron; os 4 prints existem em `evidencias/`; `ffprobe` do final anotado no resumo (duração e faixas)

- [x] 7.2 Rodar a suíte e validar a change
  - Modelo: sonnet
  - Cobre: todos os cenários desta change (parte automatizada)
  - Ler antes: specs desta change (`specs/*/spec.md`), usando `grep -n "verificação na tela"` para listar os cenários de tela
  - Arquivos: nenhum (só comandos)
  - Teste primeiro: não se aplica
  - Feito quando: `npm test` e `npm run typecheck` verdes; `openspec validate voz-e-montagem-na-tela --strict` passa

- [x] 7.2b [MANUAL] Conferir os prints dos cenários de tela
  - Prints conferidos pelo usuário em 2026-11-20: `voz_etapa.jpg`, `montagem_timeline.jpg`, `export_progresso.jpg`, `video_final_player.jpg`, `montagem_desatualizada.jpg`, `abrir_pasta.webp`.
  - Modelo: usuário
  - Cobre: todos os cenários `(verificação na tela)` desta change
  - Roteiro: 1) rode `Get-ChildItem openspec/changes/voz-e-montagem-na-tela/evidencias` no `powershell`; 2) confira que existem `voz_etapa.png` e `montagem_timeline.png` (2.4b e 6.3b) e os 4 prints da 7.1; 3) abra cada um e confirme que mostra o cenário descrito na spec; 4) se faltar algum, repita o roteiro da tarefa correspondente.
  - O agente: lista os cenários `(verificação na tela)` das specs e os arquivos esperados em `evidencias/`, avisa o usuário, mostra o roteiro e para. Só segue quando o usuário confirmar.
  - Feito quando: cada cenário `(verificação na tela)` tem print em `evidencias/`, conferido pelo usuário
