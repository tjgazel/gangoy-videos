# Proposal

## Why

Depois das changes 1 a 5 o projeto já tem imagem e clipe Ken Burns por cena, mas o usuário
não ouve a voz de nenhuma cena nem consegue montar o vídeo pela interface: a tela de voz
(`voz_projeto.vue`, 479 linhas) é monolítica e sem player, o export só existe no backend
(com o risco de concat com CRLF em `job_exportar.ts:119`) e não há player do MP4 final.
Esta change (6 do roadmap `docs/003-reanalise/roadmap.md`) entrega o primeiro vídeo
completo do produto, assistido dentro do app.

## What Changes

- Etapa Voz reescrita em componentes (`voz_config.vue`, `voz_cena_linha.vue`) com player de
  áudio por cena (via `previa_midia`), síntese por cena e "Sintetizar pendentes", status com
  `progresso_job` e rollback correto quando salvar modo/voz falha. **BREAKING** (interno):
  `frontend/src/telas/voz_projeto.vue` é removida.
- `POST /api/voz/:id` aceita `{ cenas?: number[] }` para sintetizar só as cenas
  escolhidas; o estado de voz por cena ganha `atualizado_em`.
- Export: lista do concat sem CRLF; pré-validação de `video.mp4` e do áudio exigido em todas
  as cenas, com `ErroOperacional` (422) listando as faltas em `problemas`; grava
  `video_final.mp4` e `video_final.json` (duração, tamanho, criado_em). **BREAKING**: cena
  com fala e sem `audio.wav` passa a bloquear o export (antes saía muda).
- `GET /api/projetos/:id/montagem`: clipes por cena (thumbnail, duração, áudio) e o estado do
  vídeo final (incluindo `desatualizado`).
- Etapa Montagem (`etapa_montagem.vue`): timeline horizontal, botão Exportar com
  `progresso_job` e, ao concluir, player do `video_final.mp4`, caminho, tamanho e "Abrir pasta".
- "Abrir pasta": IPC `abrir_pasta(caminho)` no preload; o main valida que o caminho está
  dentro do workspace antes de `shell.openPath`. Fora do Electron o botão fica oculto.
- Pipeline: etapa `montagem` fica `pronta` só quando `video_final.mp4` existe e é mais novo
  que todos os clipes e áudios; senão mostra "desatualizado — exporte de novo".

Fora do escopo: upload para plataformas (F5), episódios (change 10), trilha sonora e
crossfade entre cenas (fica como opção futura, ver design). Edição do texto de fala e do
falante continua na etapa Cenas.

## Capabilities

### New Capabilities
<!-- nenhuma: os comportamentos cabem nas capabilities existentes -->

### Modified Capabilities
- `export-video`: pré-validação de vídeo e áudio exigido, metadados do final, lista do concat
  sem CRLF, progresso exibido na etapa Montagem.
- `telas-projeto`: Tela de voz em componentes com player e "Sintetizar pendentes"; nova
  etapa Montagem com timeline, export e player do final.
- `voz-tts`: síntese de cenas selecionadas.
- `pipeline-producao`: regra de prontidão da etapa `montagem` por data do export.
- `shell-workspace`: abrir a pasta do vídeo final pelo Electron, restrita ao workspace.

## Impact

- Backend: `backend/modulos/job_exportar.ts`, novo `backend/modulos/montagem.ts`,
  `backend/modulos/servico_estado_projeto.ts`, rotas de voz e de export/montagem.
- Contratos: `compartilhado/contratos/montagem.ts` (novo), contrato de voz.
- Frontend: `frontend/src/telas/projeto/etapa_voz.vue`, `etapa_montagem.vue`, novos
  componentes em `frontend/src/componentes/voz/` e `frontend/src/componentes/montagem/`,
  `frontend/src/api.ts`; remoção de `voz_projeto.vue`.
- Electron: `app/main/index.ts`, `app/preload/index.ts`, novo `app/main/abrir_pasta.ts`.
- Sem migration nova (nenhuma reservada para a change 6 no roadmap §3).
