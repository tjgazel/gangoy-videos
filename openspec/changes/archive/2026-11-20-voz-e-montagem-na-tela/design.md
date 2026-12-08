# Design

## Context

Pressupõe as changes 1 a 5 aplicadas (ver `docs/003-reanalise/roadmap.md`): `ErroOperacional`
e `tratar_erro` (1), shell, `etapa_voz.vue` envolvendo `voz_projeto.vue`, `projeto_atual` e
`servico_estado_projeto.ts` (2), executor com `202`, progresso, `AbortSignal` e
`progresso_job.vue` (3), rota `GET /api/midia/:projeto_id/*caminho` e `previa_midia.vue` (4),
`cena_N/video.mp4` Ken Burns (5). Hoje `job_exportar.ts` faz mux por cena e concat com lista
em CRLF (linha 119) e decide sozinho se enfileira. O workspace fica no banco (chave
`workspace_caminho`), não no processo do Electron. O roadmap §3 não reserva migration para a
change 6.

## Goals / Non-Goals

**Goals:** cada decisão abaixo deve permitir que cada tarefa rode isolada num modelo local.

**Non-Goals:** mudar o formato de `Etapa`, da `referencia` ou do SSE; editar texto de fala ou
falante na etapa Voz (continua na etapa Cenas); transições além do corte.

## Decisions

**D1. Etapa Voz em componentes (`frontend/src/componentes/voz/`).** `voz_config.vue` recebe
projeto, personagens e vozes por props e emite `salvar_modo`, `salvar_voz_narrador`,
`salvar_voz_personagem`; `voz_cena_linha.vue` recebe a cena, o estado de voz e o job e emite
`sintetizar`. `etapa_voz.vue` orquestra (API + store). Alternativa descartada: manter uma tela só
e só acrescentar o player, porque ela já tem 479 linhas e não tem teste.

**D2. Rollback otimista.** Guardar o valor anterior antes de aplicar o novo e restaurá-lo no
`catch` (o bug em `voz_projeto.vue:349/365` deixa o seletor com o valor não salvo). Vale para
modo, voz do narrador e voz de personagem.

**D3. "Sintetizar pendentes" e "esta cena" usam o mesmo `POST /api/voz/:id`**
com corpo opcional `{ cenas?: number[] }` (zod `.strict()`, inteiros ≥ 1). Pendente = sem
`audio.wav` ou último job em `erro`. Alternativa descartada: N chamadas da rota por cena, que
multiplicam requisições e espalham a regra de 202.

**D4. Player de áudio.** `previa_midia` ganha (se a change 4 não tiver) o tipo `audio`, com
`<audio controls preload="none">`. URL: `/api/midia/<id>/cena_N/audio.wav?v=<atualizado_em>`,
para o navegador não servir o áudio antigo após nova síntese. A rota de mídia precisa aceitar
`.wav` (conferir na tarefa).

**D5. Áudio exigido.** Em qualquer modo, a cena exige `audio.wav` quando o texto falado
(`texto_fala ?? descricao`, a mesma regra do job de voz) não é vazio após `trim`. Cena sem fala
sai com silêncio. Função pura `audio_exigido(cena)` em `backend/modulos/montagem.ts`.

**D6. Pré-validação antes de enfileirar.** `validar_montagem(...)` (pura, em `montagem.ts`)
devolve a lista de faltas. A rota `POST /api/exportar/:id` lança `ErroOperacional` 422 com
`erro` resumido, `sugestao` e `problemas: [{ campo: 'cena_N', mensagem: 'sem video.mp4' |
'sem audio.wav' }]` (mesmo formato de `ProblemaContrato`). Só depois cria o job. O job revalida
no início (os arquivos podem sumir entre o pedido e a execução).

**D7. Mux uniforme e concat sem CRLF.** O mux de cada cena força `-ar 48000 -ac 2` e `-c:a aac`
nos dois ramos (com `audio.wav` e com `anullsrc`), porque o Kokoro grava 24 kHz mono e o
`anullsrc` padrão é 44,1 kHz estéreo: o concat com `-c copy` exige parâmetros iguais. A lista
usa `\n` e `/`. Vídeo continua `-c:v copy` (os clipes da change 5 já são uniformes).

**D8. Escrita atômica do final.** O ffmpeg grava `video_final.tmp.mp4`; ao terminar sem erro,
renomeia para `video_final.mp4` e grava `video_final.json`. Cancelar ou falhar mantém o final
anterior intacto e nunca deixa um arquivo pela metade com data nova (o que marcaria a montagem
como pronta).

**D9. Metadados em arquivo, sem migration.** `video_final.json` =
`{ duracao_s: number|null, tamanho_bytes, criado_em }`. A duração vem de uma sonda injetável
`FuncaoSondar(arquivo) => Promise<number|null>` que roda `ffprobe -v error -show_entries
format=duration -of csv=p=0` (binário ao lado do ffmpeg detectado), implementada em `backend/modulos/executar_ffmpeg.ts` (módulo criado pela change `video-ken-burns`, que concentra execução de ffmpeg/ffprobe). Sem ffprobe, `null` sem
falhar o export. Alternativa descartada: coluna no banco, que exigiria migration fora das
faixas reservadas.

**D10. Progresso do export.** n + 1 passos (um por cena mesclada e um para a costura), com
etapa em pt-BR ("Mesclando cena 2 de 3", "Costurando o vídeo"). O `AbortSignal` do executor
vai para o `execFile` (opção `signal`).

**D11. Transição: só corte nesta change; crossfade fica como opção futura.** O `xfade` obriga
a recodificar o vídeo inteiro (hoje `-c:v copy`), a calcular offsets cumulativos e encurta o
total em 0,3 s por junção, o que contradiz a regra "duração da cena pelo vídeo". Fica registrado
como futuro campo `transicao: 'corte' | 'crossfade'` no corpo do export, sem código agora.

**D12. Desatualizado.** Função pura `estado_final(pasta, cenas)` em `montagem.ts`: final
presente e `mtimeMs` maior que o máximo entre os `video.mp4` e `audio.wav` existentes. Usada por
`GET /api/projetos/:id/montagem` e por `servico_estado_projeto.ts` (etapa `montagem`), para
uma regra só.

**D13. `GET /api/projetos/:id/montagem`.** Contrato zod em
`compartilhado/contratos/montagem.ts`: `cenas[{ ordem, video, duracao_s, audio, audio_exigido,
miniatura }]` e `final{ presente, caminho, url, duracao_s, tamanho_bytes, criado_em,
desatualizado }`. A duração por cena usa a sonda com cache em memória por caminho + `mtimeMs`;
sem sonda, cai na `duracao_cena_s` do projeto. Miniatura: `/api/midia/<id>/cena_N/imagem.png`.

**D14. Abrir pasta.** Função pura `validar_caminho_workspace(caminho, workspace)` em
`app/main/abrir_pasta.ts` (sem importar `electron`, testável em node): exige caminho absoluto,
`path.resolve` dos dois, `path.relative` sem `..` nem caminho absoluto, comparação sem
diferenciar maiúsculas no win32; arquivo vira o `dirname`. O main obtém o workspace sozinho com
`GET http://127.0.0.1:8787/api/workspace` (não confia no renderer) e só então chama
`shell.openPath`. O preload expõe `abrir_pasta(caminho): Promise<{ ok, erro? }>`. O frontend
mostra o botão só se `window.gangoy?.abrir_pasta` existir. Alternativa descartada:
`shell.showItemInFolder` sem validação, que abriria qualquer caminho vindo do renderer.

**D15. Síntese de voz pelo Kokoro ONNX local (kokoro_onnx), sem `KPipeline`.** O instalador já
baixa `onnx-community/Kokoro-82M-v1.0-ONNX` (`pesos/onnx/model.onnx` e `pesos/voices/<voz>.bin`,
float32 cru, forma `(N, 1, 256)`); não há `.pth` nem cache do Hugging Face, e o `KPipeline` do
kokoro 0.9.4 baixaria o modelo PyTorch de `hexgrad/Kokoro-82M`. Por isso o `sintetizar.py`:
acha o `.onnx` com busca recursiva em `pesos/`; lê a voz com `np.fromfile(...).reshape(-1, 1, 256)`;
abre `onnxruntime.InferenceSession` só com `CPUExecutionProvider` (a GPU é do Ollama) e usa
`kokoro_onnx.Kokoro.from_session(...).create(texto, voice=<array>, lang="pt-br")` (G2P do
espeak-ng embutido em `espeakng_loader`, sem rede). Como o `kokoro_onnx` exige um `.npz` de vozes no
construtor, grava-se um `.npz` mínimo e temporário na pasta da saída (`ferramentas/.saida_tmp/<uuid>/`),
fechado e apagado logo após carregar. O WAV sai pelo módulo `wave` (PCM 16 bits, mono, 24 kHz), sem
soundfile; zero amostras viram `ok:false` em pt-BR. O `instalar_kokoro.ts` não muda. Alternativa
descartada: baixar o `.pth` e usar o `KPipeline` (mais download, torch pesado na síntese).

## Risks / Trade-offs

- [As APIs exatas das changes 3 a 5 ainda não existem] → cada tarefa manda ler o arquivo real
  (`executor`, `previa_midia`, `servico_estado_projeto`) antes de codar e adapta o nome do
  parâmetro, sem mudar o comportamento da spec.
- [Recodificar áudio para 48 kHz custa tempo] → é só o áudio, segundos por cena.
- [Sonda de duração em cada `GET montagem`] → cache por `mtimeMs`; poucas cenas por projeto.
- [Porta 8787 fixa no main] → aceitável até a change 8, que leva a API para o Electron.
- [Export passa a recusar cena com fala sem áudio] → a recusa lista as cenas e a etapa Voz tem
  "Sintetizar pendentes".
