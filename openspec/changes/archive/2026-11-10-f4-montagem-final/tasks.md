# Tasks

## 1. Mesclagem por cena (teste primeiro)

- [x] 1.1 Acrescentar em `testes/job_exportar.test.ts` os cenários "Exportação
  com todos os clipes e áudio (F4)", "Cena sem áudio (F4)" e "Áudio maior que
  o clipe (F4)": o fake de ffmpeg grava os args e a verificação é o teste
  falhando sem a implementação (vermelho).
- [x] 1.2 Implementar em `backend/modulos/job_exportar.ts` a fase de mux por
  cena: com áudio (`-c:v copy -c:a aac -af apad -shortest`), sem áudio
  (`-f lavfi -i anullsrc`, mesmo par de codificadores), mantendo `FuncaoFfmpeg`
  e a pré-condição de vídeo — verificação: `vitest run
  testes/job_exportar.test.ts` fica verde.

## 2. Concat final

- [x] 2.1 Apontar o concat demuxer para os `completo.mp4` por cena, mantendo
  `-c copy` (cobre o cenário "Exportação com todos os clipes e áudio (F4)") —
  verificação: a suíte `testes/job_exportar.test.ts` completa fica verde,
  incluindo o cenário "Cena sem vídeo (F4)" herdado da F2.

## 3. Verificação final

- [x] 3.1 Rodar a suíte completa (vitest + pytest) e conferir na tela Render
  o cenário "Exportar MP4" com projeto que tenha áudio de cena —
  verificação: tudo verde e o `video_final.mp4` final tem som na cena com
  áudio e silêncio na cena sem; depois rodar `graphify update .` e confirmar
  a atualização do grafo.

## Workflow follow-up

- Arquivar a change (`openspec archive`) depois da revisão do usuário.
- Conferir o arquivamento (delta aplicado na spec `export-video`).
