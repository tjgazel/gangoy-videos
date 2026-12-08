# Proposal

## Why

O vídeo por cena hoje é um stub inválido do ComfyUI (`workflow_comfyui.ts:107-141`: nó
`VHS_VideoImage` inexistente, sem VAEDecode, seed fixo 42), então nenhuma cena ganha clipe e o
vídeo final nunca sai. A visão original (`docs/001-fundacao/001-fundacao.spec.md:14`) prevê dois
modos por projeto, e o modo Ken Burns (imagem + ffmpeg, sem modelo de vídeo) é o que destrava a
montagem (change 6) com o que já existe depois da change 4.

## What Changes

- Migration `011`: coluna `projetos.modo_video` (`ken_burns` padrão, `movimento`).
- Módulo puro `backend/modulos/ken_burns.ts`: monta os argumentos do ffmpeg (`zoompan` com
  movimento determinístico por seed: zoom-in, zoom-out, pan à esquerda, pan à direita).
- Job de vídeo Ken Burns (`backend/modulos/job_video_ken_burns.ts`) no executor da change 3:
  ffmpeg por `execFile`, progresso por `-progress pipe:1`, cancelamento pelo `AbortSignal`,
  duração pela voz da cena (WAV) ou pela duração da cena, limitada a 3–6 s.
- O job de vídeo escolhe o executor pelo `modo_video`; `movimento` responde "em breve".
- **BREAKING (interno):** remoção do workflow de vídeo inválido (`montar_workflow_video`) e do
  `job_render_video.ts` via ComfyUI, com os testes deles; a change 9 reescreve o img2vid.
- Rotas novas: vídeo de uma cena e "gerar vídeos pendentes" (só cenas com imagem e sem vídeo).
- Etapa Render: card de cena com imagem → vídeo, player (`previa_midia` tipo video), progresso,
  seletor de modo de vídeo nas opções do render.
- Pipeline: a etapa `render` só fica `pronta` quando todas as cenas têm `video.mp4`.

Fora do escopo: movimento por IA (change 9), transições entre cenas e mixagem de áudio
(montagem, change 6), duração livre por cena (change 7).

## Capabilities

### New Capabilities
- `video-por-cena`: geração do clipe de cada cena a partir da imagem (modo Ken Burns), com
  duração, progresso, cancelamento e geração dos vídeos pendentes.

### Modified Capabilities
- `render-comfyui`: o requisito "Renderização de vídeo por cena" deixa de depender do ComfyUI e
  passa a escolher o executor pelo modo de vídeo do projeto.
- `projetos`: novo requisito do campo `modo_video` por projeto.
- `telas-projeto`: novo requisito do card de cena com vídeo e do seletor de modo na etapa Render.
- `pipeline-producao`: novo requisito da etapa `render` contada por `video.mp4`.

## Impact

- Backend: `banco/migrations/011_modo_video.sql`, `backend/contratos/esquema_projeto.ts`,
  `backend/modulos/projetos.ts`, `backend/modulos/ken_burns.ts` (novo),
  `backend/modulos/job_video_ken_burns.ts` (novo), `backend/modulos/workflow_comfyui.ts`,
  `backend/modulos/job_render_video.ts` (removido), `backend/modulos/servico_estado_projeto.ts`,
  rotas de render em `backend/servidor.ts` (ou no módulo de rotas criado pela change 3).
- Frontend: `frontend/src/telas/projeto/etapa_render.vue`, card de cena, `frontend/src/api.ts`,
  `compartilhado/contratos/*`.
- Dependência: ffmpeg instalado pelo app em `ferramentas/ffmpeg/` (já detectado por
  `probes_reais().ffmpeg_binario()`); nenhuma dependência nova de npm.
