# Tasks

Cada tarefa mexe em no máximo 5 arquivos de código. Ordem: teste primeiro, implementação mínima e suíte verde ao fim de cada tarefa.

## 1. Download e dados

- [ ] 1.1 Ferramenta de download (D1): `ferramentas/download/requisitos.txt`, instalação do site próprio e do `deno.exe` em `instalar_ferramentas.ts`, sonda de `yt_dlp` e item no painel de Sistema.
  - Testes em `testes/instalar_ferramentas.test.ts`.
  - Cobre: Ferramenta de download.
- [ ] 1.2 `backend/modulos/youtube_download.ts` (D1-D3): normalizar URL (canal, vídeo, recusa), listar canal com `--flat-playlist`, completar campos faltantes, baixar em 720p e traduzir recusas do YouTube; spawn injetável.
  - Testes em `testes/youtube_download.test.ts`.
  - Cobre: Link inválido.
- [ ] 1.3 Migração `039_referencias.sql`, `compartilhado/contratos/referencias.ts` e `backend/modulos/referencias.ts` (D8): CRUD, deduplicação por URL normalizada e a seleção 3+2 como função pura.
  - Testes em `testes/referencias.test.ts`.
  - Cobre: Canal repetido; Pré-seleção; Seleção fora do limite.

## 2. Análise

- [ ] 2.1 `executar_ffmpeg.ts` com `ao_stderr_linha` (D7) e `backend/modulos/analise_midia.ts`: planos por cena, LUFS, silêncios, quadros do meio de cada plano e miniaturas de 480 px.
  - Testes em `testes/analise_midia.test.ts` (parsers com stderr de exemplo).
  - Cobre: parte medida de Ficha gravada.
- [ ] 2.2 `ferramentas/tts/transcrever.py` com `--segmentos` e idioma automático, e `transcritor.ts` com `transcrever_segmentos` e tempo limite pela duração (D4).
  - Testes em `testes/transcritor.test.ts`.
  - Cobre: fala de Ficha gravada; fala "não medida" sem transcritor.
- [ ] 2.3 `servico_ollama.ts` com `images` e `backend/modulos/descrever_quadros.ts` (D5): escolha do modelo com visão, lotes de 4 e consolidação.
  - Testes em `testes/descrever_quadros.test.ts` e `testes/servico_ollama.test.ts`.
  - Cobre: visual de Ficha gravada.

## 3. Jobs e API

- [ ] 3.1 `backend/modulos/job_estudar_video.ts` (D9): download ou arquivo, quatro análises, ficha pelo LLM, limpeza no `finally`, regravação pelo id do vídeo; registro em `manipuladores_jobs.ts`.
  - Testes em `testes/job_estudar_video.test.ts`.
  - Cobre: Ficha gravada; Pasta temporária vazia; Falha no meio; Retomada.
- [ ] 3.2 `backend/modulos/job_resumir_canal.ts` e o disparo pelo último `estudar_video` do canal.
  - Testes em `testes/job_resumir_canal.test.ts`.
  - Cobre: Canal resumido.
- [ ] 3.3 `backend/rotas/referencias.ts` (cadastro por link ou arquivo, seleção, estudar, listar, apagar, quadros estáticos) e registro em `servidor.ts`.
  - Testes em `testes/rotas_referencias.test.ts`.
  - Cobre: Canal novo; Link inválido; Ferramenta ausente.

## 4. Tela

- [ ] 4.1 `api.ts`, item no `rail_app.vue`, rota em `router.ts` e `frontend/src/telas/referencias.vue`: lista, cadastro, seleção editável, "Estudar" e progresso.
  - Teste em `testes/ui/referencias.test.ts`.
  - Cobre: Estudar pela tela.
- [ ] 4.2 `frontend/src/componentes/referencias/ficha_referencia.vue`: ficha do canal, fichas dos vídeos e quadros.
  - Teste em `testes/ui/ficha_referencia.test.ts`.
  - Cobre: exibição de Ficha gravada e Canal resumido.

## 5. Verificação

- [ ] 5.1 Suíte completa e typecheck verdes; estudar um canal dark real em português e um em inglês, anotar o tempo por vídeo no `design.md` e conferir as fichas e os quadros.
  - Cobre: Ficha na tela.
