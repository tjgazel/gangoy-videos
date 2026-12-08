# Design

## Context

Ver `proposal.md` (Why). Esta change pressupõe as changes 1 a 4 aplicadas (roadmap
`docs/003-reanalise/roadmap.md` §1): executor de jobs com `executar_como_job`, `reportar` e
`AbortSignal` (change 3), referência `video:<projeto_id>:cena_<n>` (§6), rota
`/api/midia/:projeto_id/*caminho` e `previa_midia.vue` (change 4), storyboard da etapa Render com a
imagem real (change 4), `servico_estado_projeto.ts` (change 2) e helpers `pasta_cena` em
`backend/caminhos.ts`. O ffmpeg do app fica em `ferramentas/ffmpeg/` e é achado por
`probes_reais().ffmpeg_binario()` (`backend/modulos/ferramentas.ts:262-275`). O Kokoro grava
`audio.wav` PCM na pasta da cena (`job_sintetizar_voz.ts:96`).

## Goals / Non-Goals

**Goals:** clipe reprodutível por cena (mesmo seed → mesmo arquivo de argumentos), sem GPU,
cancelável e com progresso real; nenhum código de vídeo quebrado ativo.

**Non-Goals:** detectar vídeo "desatualizado" quando a voz muda depois do clipe (o card oferece
"Refazer vídeo"); movimento por IA; transições; ajuste fino de easing.

## Decisions

### D-1 Argumentos do ffmpeg (módulo puro `ken_burns.ts`)
`montar_args_ken_burns({ imagem, saida, duracao_s, fps, largura, altura, seed })` devolve `string[]`:
`-y -hide_banner -nostats -progress pipe:1 -i <imagem> -vf <filtro> -frames:v <N> -r 24
-c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p -movflags +faststart <saida>`, com
`N = round(duracao_s * fps)` e filtro
`scale=2W:2H:force_original_aspect_ratio=increase:flags=lanczos,crop=2W:2H,zoompan=z=…:x=…:y=…:d=N:s=WxH:fps=24`.
Expressões usam `on` (índice do frame de saída), não o acumulador `zoom+passo`, para o movimento
ser função só do frame (determinístico e sem deriva):
- `zoom_in`: `z=1+0.15*on/(N-1)`, x/y centrados (`iw/2-(iw/zoom/2)`, `ih/2-(ih/zoom/2)`);
- `zoom_out`: `z=1.15-0.15*on/(N-1)`, centrado;
- `pan_esquerda` / `pan_direita`: `z=1.15`, `x=(iw-iw/zoom)*(1-on/(N-1))` ou `*on/(N-1)`, y centrado.
Escolha do movimento: hash FNV-1a 32 bits do seed (string hex da cena, `005_cenas.sql`) `% 4`.
`fps` fixo em 24; resolução `720p → 1280x720`, `1080p → 1920x1080`.
Alternativas descartadas: escala 4x antes do zoompan (some o tremor também, mas 7680x4320 em
1080p custa memória e tempo demais para CPU); `zoom+0.0015` acumulado (depende do histórico e
gera tremor de arredondamento); movimento aleatório por `Math.random` (não reprodutível).

### D-2 Regra de duração (decisão local)
`duracao_clipe = limitar(audio ? duracao_wav_s(audio.wav) : projeto.duracao_cena_s, 3, 6)`,
arredondada a 0,1 s. A duração do WAV vem do cabeçalho RIFF (`byte_rate` do chunk `fmt ` e
tamanho do chunk `data`), lido com `readSync` dos primeiros 64 KB, em função pura
`duracao_wav_s(buffer)`. Quando a change 7 criar `cenas.duracao_s`, ela substitui
`projeto.duracao_cena_s` nesta regra. Áudio acima de 6 s é cortado na montagem (spec
`export-video`, "Áudio maior que o clipe"); a change 7 resolve com duração livre.
Alternativa descartada: `ffprobe` (segundo processo e segundo binário para um formato que o app
mesmo produz; o cabeçalho WAV é testável sem ferramenta).

### D-3 Execução do ffmpeg com progresso e cancelamento
`backend/modulos/executar_ffmpeg.ts` exporta o tipo injetável
`ExecutarFfmpeg = (args, { signal, ao_progresso_linha }) => Promise<void>` e a implementação real
`criar_executar_ffmpeg(binario, args_prefixo = [])`, que usa `execFile` (como
`job_exportar.ts:46-61`) com a opção `signal`, lê `filho.stdout` linha a linha e rejeita com
`ErroOperacional` quando o código de saída ≠ 0 (últimas linhas do stderr no log, mensagem pt-BR).
`ler_progresso_ffmpeg(linha, total_frames)` (puro) converte `frame=K` em `min(99, round(100*K/N))`;
o 100 vem só no sucesso. O `args_prefixo` permite o "ffmpeg fake": `process.execPath` +
`testes/fixtures/ffmpeg_fake.mjs`, um script que imprime `frame=…` e espera, usado para provar
que o abort mata o processo.

### D-4 Job de vídeo e escolha de executor
`backend/modulos/job_video_ken_burns.ts` exporta `executar_video_ken_burns(dados, { reportar, signal }, deps)`
para o handler de `executar_como_job`. Grava em `video.parcial.mp4` e só renomeia para
`video.mp4` no sucesso; no erro ou abort apaga o parcial. Um mapa
`executores_video: Record<ModoVideo, …>` escolhe o executor; `movimento` lança
`ErroOperacional` 422 ("O modo Movimento (IA) chega em breve.", sugestão "Use o modo Ken Burns.").
Nome do job continua `render_video`; referência `video:<projeto_id>:cena_<ordem>`.

### D-5 Rotas e encadeamento (decisão local, fora do §4 do roadmap)
- `POST /api/render/:id/videos-pendentes` → `202 { jobs: [{ id, referencia }] }`, só cenas com
  `imagem.png` e sem `video.mp4` (lista vazia é 202, não erro).
- `POST /api/render/:id/cena/:ordem/video` → `202 { jobs: [...] }`; refaz mesmo com vídeo
  existente; 422 se a cena não tem imagem.
- Ambas respondem 422 (D-4) quando `modo_video = "movimento"`.
- "Renderizar tudo" (`POST /api/render/:id`, changes 3–4): quando o job de imagem de uma cena
  conclui com sucesso e o modo é `ken_burns`, o handler enfileira o job de vídeo da mesma cena.
  Encadear no fim do job de imagem garante a ordem mesmo se o executor rodar CPU e GPU em
  paralelo. Alternativa descartada: enfileirar imagem e vídeo juntos e confiar na ordem da fila.
- O modo é trocado por `PUT /api/projetos/:id` (contrato de projeto), não no corpo do render.

### D-6 Remoção do stub do ComfyUI
Remover `montar_workflow_video`, `ParamsVideo` e o que só ele usa de `workflow_comfyui.ts`, o
`job_render_video.ts` e os testes deles (`testes/workflow_comfyui.test.ts:77-125`,
`testes/job_render_video.test.ts`). Fica um comentário em `workflow_comfyui.ts`: "img2vid real
será reescrito na change 9 (movimento-real-comfyui)". Alternativa descartada: manter atrás de
flag (código inválido continuaria compilando e sendo testado contra fake).

### D-7 Estado por cena e pipeline
O estado de render por cena (contrato da change 4) ganha `video_url` (via `/api/midia`, com
`?v=<mtime>` para furar cache ao refazer) ou `null`. Em `servico_estado_projeto.ts`, a etapa
`render` passa a ter `feitas` = cenas com `video.mp4` e `pronta` só com `feitas === total > 0`; as
regras de `andamento` e `erro` ficam as da change 3/4, agora considerando jobs `video:` também.

### D-8 Frontend
O card de cena do storyboard (change 4) mostra imagem → vídeo: `previa_midia` tipo `video` quando
há `video_url`; `progresso_job` quando há job `video:` ativo (filtrado em `projeto_atual.ts` pela
`referencia`); botão "Gerar vídeo"/"Refazer vídeo" quando há imagem. Opções do render: `v-btn-toggle`
"Ken Burns" / "Movimento (IA)" (este `disabled` com `v-tooltip` "em breve"). Botão "Gerar vídeos
pendentes" com a contagem e `disabled` quando zero.

## Risks / Trade-offs

- [zoompan lento em 1080p na CPU] → `-preset medium`, um vídeo por vez no executor; medir na
  verificação real e registrar o tempo por clipe em `tasks.md`.
- [Imagem com proporção diferente da saída] → `force_original_aspect_ratio=increase` + `crop`
  centraliza; perde bordas, aceitável no Ken Burns.
- [Voz gerada depois do vídeo deixa o clipe com duração antiga] → "Refazer vídeo" no card;
  detecção automática fica para depois.
- [Assinatura real de `executar_como_job` diferente do suposto] → a tarefa 3.2 lê o executor
  antes e adapta só o adaptador do handler, sem mudar `ken_burns.ts`.

## Migration Plan

`011_modo_video.sql`: `ALTER TABLE projetos ADD COLUMN modo_video TEXT NOT NULL DEFAULT 'ken_burns'
CHECK (modo_video IN ('ken_burns','movimento'))`, idempotente como `007`/`008` (padrão de
`aplicar_migracoes`). Rollback: ignorar a coluna (o código anterior não a lê).
