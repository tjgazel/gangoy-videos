# Tasks

> Uma tarefa por vez, teste primeiro. Testes com banco temporário, Ollama, ComfyUI, Kokoro e ffmpeg fakes; nunca o workspace real. "Modelo" é o subagente sugerido. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. `backend/servidor.ts`, `backend/modulos/enredo.ts`, `backend/modulos/job_enredo.ts` e `frontend/src/api.ts` usam CRLF.

## 1. Backend: cena e assinaturas

- [x] 1.1 Migration 023
  - Modelo: haiku
  - Cobre: design D1
  - Arquivos: `banco/migrations/023_cena_edicao.sql` (novo), `testes/migration_023.test.ts` (novo)
  - Teste primeiro: as três colunas nulas em `cenas`; `sugestoes_cena` com chave (projeto_id, ordem, alvo) e cascata ao apagar o projeto.
  - Feito quando: o teste verde

- [x] 1.2 Edição de cena
  - Modelo: sonnet
  - Cobre: edicao-cena, Edição de cena (os dois cenários); design D3
  - Ler antes: `GET /api/projetos/:id/cenas` em `backend/servidor.ts:507`, `backend/contratos/esquema_cena.ts`, `backend/rotas/personagens.ts` (padrão de PATCH)
  - Arquivos: `backend/rotas/cenas.ts` (novo, registrado em `servidor.ts`), `backend/contratos/esquema_cena_edicao.ts` (novo), `backend/servidor.ts`, `testes/rotas_cena_editar.test.ts` (novo)
  - Teste primeiro: os dois cenários, 400 por chave desconhecida, `duracao_s` 7 e `texto_fala` com 601 caracteres, 404.
  - Feito quando: o teste verde

- [x] 1.3 Assinaturas calculadas e gravadas pelos jobs de voz e imagem
  - Modelo: sonnet
  - Cobre: edicao-cena, Assinatura e estado desatualizado (gravação); design D2
  - Ler antes: `resolver_voz` em `backend/modulos/voz.ts`, `prompt_da_cena` em `backend/modulos/prompt_cena.ts`, o fim de `job_sintetizar_voz.ts` e `job_render_imagem.ts`
  - Arquivos: `backend/modulos/assinatura_cena.ts` (novo), `backend/modulos/job_sintetizar_voz.ts`, `backend/modulos/job_render_imagem.ts`, `testes/assinatura_cena.test.ts` (novo), `testes/job_render_imagem.test.ts`
  - Teste primeiro: funções puras estáveis e sensíveis a cada entrada; job de voz e de imagem gravam a assinatura ao concluir (e não em erro).
  - Feito quando: os testes e os de `job_sintetizar_voz` verdes

- [x] 1.4 Assinatura do vídeo e `desatualizada` nos estados
  - Modelo: sonnet
  - Cobre: edicao-cena, Assinatura e estado desatualizado (os três cenários)
  - Ler antes: `job_video_ken_burns.ts`, `job_movimento.ts`, `estado_render_cenas` em `servico_estado_projeto.ts`, `GET /api/voz/:id/estado` em `backend/rotas/voz.ts:143`
  - Arquivos: `backend/modulos/job_video_ken_burns.ts`, `backend/modulos/job_movimento.ts`, `backend/modulos/servico_estado_projeto.ts`, `backend/rotas/voz.ts`, `testes/estado_desatualizado.test.ts` (novo)
  - Teste primeiro: os três cenários e o vídeo desatualizado quando a imagem muda.
  - Feito quando: o teste e as suítes de voz e render verdes

## 2. Backend: IA, vozes e pendentes

- [x] 2.1 Reescrita da fala
  - Modelo: sonnet
  - Cobre: edicao-cena, Reescrita da cena pela IA ("Sugestão de fala", rotas GET e DELETE); design D4
  - Ler antes: `backend/modulos/job_enredo.ts` (padrão de job Ollama), `backend/modulos/manipuladores_jobs.ts`, `backend/contratos/esquema_enredo.ts`
  - Arquivos: `backend/modulos/reescrever_cena.ts` (novo: prompt, esquema e manipulador), `backend/modulos/manipuladores_jobs.ts`, `backend/rotas/cenas.ts`, `testes/reescrever_cena.test.ts` (novo)
  - Teste primeiro: o cenário, 400 sem instrução ou com mais de 1.000 caracteres, 404 da sugestão ausente, DELETE.
  - Feito quando: o teste verde

- [x] 2.2 Reescrita da imagem com proposta de ficha
  - Modelo: sonnet
  - Cobre: edicao-cena, Reescrita da cena pela IA (os dois cenários da imagem); design D4
  - Arquivos: `backend/modulos/reescrever_cena.ts`, `testes/reescrever_cena.test.ts`
  - Teste primeiro: os dois cenários; o prompt manda as fichas dos presentes e pede `prompt_visual` em inglês.
  - Feito quando: o teste verde

- [x] 2.3 Uso das vozes
  - Modelo: haiku
  - Cobre: edicao-cena, Uso das vozes; design D7
  - Arquivos: `backend/rotas/cenas.ts`, `testes/rotas_vozes_uso.test.ts` (novo)
  - Teste primeiro: o cenário, o narrador no modo narrado e personagem sem fala fora da lista.
  - Feito quando: o teste verde

- [x] 2.4 Gerar o pendente do episódio
  - Modelo: sonnet
  - Cobre: edicao-cena, Gerar o pendente do episódio; design D5
  - Ler antes: `backend/rotas/render.ts`, `enfileirar_video_cena` em `backend/modulos/enfileirar_video.ts`, `POST /api/voz/:id` em `backend/rotas/voz.ts`
  - Arquivos: `backend/rotas/cenas.ts`, `backend/modulos/job_render_imagem.ts`, `testes/rotas_episodio_midia.test.ts` (novo)
  - Teste primeiro: o cenário; nada a fazer → 200 com lista vazia; o vídeo é encadeado só no sucesso da imagem (o encadeamento já existia).
  - Feito quando: o teste verde

## 3. Backend: legenda e áudio

- [x] 3.1 Montar legendas
  - Modelo: haiku
  - Cobre: export-video, Legenda e áudio separados ("Tempos da legenda", "Fala longa dividida"); design D6
  - Arquivos: `backend/modulos/legenda.ts` (novo: `montar_legendas`, `para_srt`, `para_vtt`), `testes/legenda.test.ts` (novo)
  - Teste primeiro: os dois cenários, acentos em UTF-8 e o cabeçalho `WEBVTT`.
  - Feito quando: o teste verde

- [x] 3.2 Exportação com legenda e áudio
  - Modelo: sonnet
  - Cobre: export-video, Legenda e áudio separados ("Arquivos ao lado do vídeo")
  - Ler antes: `backend/modulos/job_exportar.ts`, `testes/job_exportar_episodio.test.ts`
  - Arquivos: `backend/modulos/job_exportar.ts`, `backend/modulos/montagem.ts` (estado lista os arquivos), `testes/job_exportar_legenda.test.ts` (novo), `testes/job_exportar.test.ts`
  - Teste primeiro: o cenário; os argumentos do ffmpeg (faixa `mov_text`, `language=por`, extração do `.m4a`); falha no ffmpeg preserva o final anterior.
  - Feito quando: os testes de exportação verdes

## 4. Frontend

- [x] 4.1 API do cliente
  - Modelo: haiku
  - Arquivos: `frontend/src/api.ts`, `testes/ui/api_cena.test.ts` (novo)
  - Teste primeiro: `editar_cena`, `reescrever_cena`, `obter_sugestao`, `descartar_sugestao`, `uso_vozes`, `gerar_pendente_episodio`, `gerar_voz_cena` e os campos `desatualizada` e de legenda nos tipos.
  - Feito quando: o teste verde e o typecheck limpo

- [x] 4.2 Card de cena editável
  - Modelo: sonnet
  - Cobre: telas-projeto, Tela de edição do episódio ("Estado desatualizado"); design D8
  - Arquivos: `frontend/src/componentes/projeto/card_cena_edicao.vue` (novo), `testes/ui/card_cena_edicao.test.ts` (novo)
  - Teste primeiro: o cenário; salvar emite os campos mudados; botões emitem `gerar` com o tipo.
  - Feito quando: o teste verde

- [x] 4.3 Tela do episódio e clique no card
  - Modelo: sonnet
  - Cobre: telas-projeto, Tela de edição do episódio ("Editar e gerar a voz"); design D8
  - Arquivos: `frontend/src/telas/projeto/editar_episodio.vue` (novo), `frontend/src/router.ts`, `frontend/src/telas/projeto/etapa_roteiro.vue`, `testes/ui/editar_episodio.test.ts` (novo)
  - Teste primeiro: o cenário, "Gerar o pendente do episódio" com o total e o card do Roteiro levando à rota.
  - Feito quando: os testes de UI verdes

- [x] 4.4 Pedir à IA
  - Modelo: sonnet
  - Cobre: telas-projeto, Pedir à IA na cena
  - Arquivos: `frontend/src/componentes/projeto/dialogo_pedir_ia.vue` (novo), `frontend/src/telas/projeto/editar_episodio.vue`, `testes/ui/dialogo_pedir_ia.test.ts` (novo)
  - Teste primeiro: o cenário, a fala aceita e a ficha gravada com a caixa marcada.
  - Feito quando: o teste verde

- [x] 4.5 Dono da voz e continuidade
  - Modelo: sonnet
  - Cobre: telas-projeto, Dono da voz e continuidade; design D7
  - Ler antes: `frontend/src/componentes/voz/seletor_voz.vue`, `voz_config.vue`, `card_personagem.vue`
  - Arquivos: `frontend/src/componentes/voz/seletor_voz.vue`, `frontend/src/componentes/voz/voz_config.vue`, `frontend/src/componentes/projeto/card_personagem.vue`, `testes/ui/seletor_voz_continuidade.test.ts` (novo)
  - Teste primeiro: os dois cenários, o marcador do dono e o "usada por".
  - Feito quando: o teste e os testes de UI de voz verdes

- [x] 4.6 Lore editável e arquivos da montagem
  - Modelo: haiku
  - Cobre: telas-projeto, Lore editável no Roteiro e Arquivos da montagem; design D9
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `frontend/src/telas/projeto/etapa_montagem.vue`, `testes/ui/etapa_roteiro.test.ts`, `testes/ui/etapa_montagem_episodios.test.ts`
  - Antes: a rota `/montagem` (`backend/rotas/exportar.ts`, contrato `compartilhado/contratos/montagem.ts`, `testes/rotas_montagem.test.ts`) passa a expor `legenda_srt`, `legenda_vtt` e `audio` do `EstadoFinal`; se passar de 5 arquivos, faça a parte da rota primeiro, como subtarefa.
  - Teste primeiro: o cenário da lore e os nomes dos arquivos na montagem.
  - Feito quando: os testes verdes

## 5. Verificação

- [x] 5.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela
  - Passos: `npx vitest run` e `npm run typecheck`; `graphify update .`; reiniciar o `npm run dev`; no Chrome, abrir um episódio pelo card, corrigir uma fala, gerar voz e imagem só dela, pedir à IA uma imagem, trocar a voz de um personagem com áudio (alerta), exportar o episódio e conferir o `.srt` e o `.m4a`.
  - Feito quando: suíte e typecheck verdes e os cenários conferidos

### Correções da verificação na tela (5.1)

- Cena sem fala gravada como texto vazio aparecia como alterada (`card_cena_edicao.vue`).
- O alerta de continuidade sumia depois de salvar: migration 024 (`cenas.voz_audio`), `vozes_do_audio` no uso das vozes e texto "<nome> já fala com outra voz no episódio <n>" (`seletor_voz.vue`).
- A etapa Voz não atualizava o projeto da store: a tela do episódio mostrava a voz antiga (`etapa_voz.vue`).
- Links da legenda e do áudio na Montagem eram relativos e a rota de mídia recusava `.srt`, `.vtt` e `.m4a` (`montagem_final.vue`, `backend/rotas/midia.ts`).

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
