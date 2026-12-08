# Design

## Context

O job `exportar` atual (`backend/modulos/job_exportar.ts`) costura os
`video.mp4` com concat demuxer + `-c copy` (um único chamamento ffmpeg,
`execFile` sem shell, binário detectado no painel Ferramentas). A assinatura
`FuncaoFfmpeg (binario, args, diretorio)` é injetável — os testes trocam por
fake. O handler `POST /api/exportar/:id` (`servidor.ts`) passa
`{alias, num_cenas, workspace}` e não conhece ffmpeg. Ver proposal.md para o
motivo da mudança.

## Goals / Non-Goals

**Goals:** mesclar áudio por cena preservando o concat sem re-encode do vídeo
e a injeção testável; degradar cena sem áudio sem falhar o job.

**Non-Goals:** edição de áudio, transições, áudio dentro do `video.mp4` da
cena (arquivo pertencente à F2), novo binário além do ffmpeg já detectado.

## Decisions

- **D-1 · Mux por cena + concat final (2 fases).** Para cada cena:
  `video.mp4` + `audio.wav` (quando existe) → `cena_<ordem>/completo.mp4`
  com `-c:v copy -c:a aac`. Cena sem áudio ganha trilha silenciosa
  (`-f lavfi -i anullsrc`). Depois, o concat demuxer existente aponta para os
  `completo.mp4` e mantém `-c copy`. Alternativas descartadas: (a) um único
  `filter_complex` com concat filter — re-encoderia todo o vídeo, lento e
  quebraria a garantia de copy da F2; (b) muxar sobre o próprio
  `video.mp4` — esse arquivo é dono do job de render da F2 e pré-condição de
  outros fluxos.
- **D-2 · Duração = vídeo, sem ffprobe.** `-af apad -shortest` no mux: `apad`
  estende o áudio com silêncio até o fim do vídeo (vídeo maior → silêncio) e
  `-shortest` encerra na menor entrada (áudio maior → corte no fim do clipe).
  Dispensa consulta de duração.
- **D-3 · `FuncaoFfmpeg` inalterada.** O job passa a fazer N+1 chamadas
  (N muxes + 1 concat) pela mesma injeção; o fake de teste grava os args.
- **D-4 · Pré-condição idêntica à F2.** Só enfileira se todas as cenas têm
  `video.mp4`; ausência de `audio.wav` NÃO é mais erro (muda a spec, não a
  fila). `servidor.ts` e `DadosExportar` não mudam.

## Risks / Trade-offs

- `[Risco]` concat `-c copy` exige streams idênticos em todos os `completo` →
  todos os muxes usam o mesmo par de codificadores (vídeo copiado do ComfyUI,
  aac 44,1 kHz estéreo) e o `anullsrc` declara o mesmo layout/taxa.
- `[Trade-off]` N+1 chamadas ffmpeg em vez de 1: cenas são poucas (dezenas no
  máximo) e o mux só copia vídeo; o custo é o encode aac por cena.

## Migration Plan

Sem migração (sem banco, sem API). Rollback: reverter o código do job; os
artefatos `completo.mp4` são intermediários e podem ser apagados.
