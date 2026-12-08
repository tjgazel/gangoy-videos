# Proposal

## Why

A F2 já costura os `video.mp4` das cenas em `video_final.mp4` (ffmpeg, sem
áudio) e a F3 já sintetiza `audio.wav` por cena (Kokoro-TTS). O vídeo final
ainda é mudo: falta juntar os dois, cena a cena, para entregar o exportável
pronto que o nome da funcionalidade promete ("montagem final").

## What Changes

- O job `exportar` passa a mesclar, cena a cena, o `cena_<ordem>/video.mp4`
  com o `cena_<ordem>/audio.wav` (ffmpeg, via `execFile` do Node, binário
  detectado no painel Ferramentas) antes de costurar tudo em
  `projetos/<alias>/video_final.mp4`.
- Duração definida pelo vídeo: áudio maior que o clipe é cortado no fim da
  cena; clipe maior que o áudio ganha silêncio até o fim.
- Cena sem `audio.wav` sai no export só com vídeo (degradação suave, sem
  falhar o job).
- Sem mudanças de API: `POST /api/exportar/:id` e o SSE continuam iguais; o
  botão "Exportar MP4" na tela Render mantém rótulo e comportamento visível.

**Fora do escopo:** edição de áudio (normalização, fade, trilha de fundo),
transições entre cenas, áudio embutido no `video.mp4` da cena (o mux fica só
no export), e outros motores de TTS.

## Capabilities

### New Capabilities

(nenhuma)

### Modified Capabilities

- `export-video`: o requisito "Exportação de MP4 final" muda — o job
  `exportar` passa a mesclar o áudio da cena quando presente e a tolerar cena
  sem áudio; o requisito "Progresso da exportação" não muda.

## Impact

- `backend/modulos/job_exportar.ts`: a montagem passa a receber os caminhos
  dos `audio.wav` por cena e injeta o ffmpeg com a mesclagem (padrão
  `FuncaoFfmpeg`, como já é feito).
- `backend/servidor.ts`: o handler `POST /api/exportar/:id` passa a resolver
  o áudio de cada cena (arquivo presente ou ausente) antes de chamar o job.
- Testes em `testes/` (vitest): os mocks de ffmpeg cobrem mesclagem com
  áudio, sem áudio e corte de áudio maior que o clipe.
- Sem novo banco, sem nova migração, sem nova tela.
