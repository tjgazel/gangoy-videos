# Tasks

## 0. Bug do detalhe (só frontend)

- [ ] 0.1 Trocar o `fetch('http://127.0.1:…')` por `obter_estado_voz(id)` no detalhe,
  tipar `estado_voz` como `EstadoVoz | null` (ler `.cenas`) e remover o vestígio
  `EstadoCenaVoz` no `api.ts` (specs: `cliente-api` — Estado de voz no detalhe).
  Verificação na tela: abrir um projeto → "Carregando…" não trava e sem `TypeError`.
  Arquivos: `frontend/src/telas/detalhe_projeto.vue`, `frontend/src/api.ts`

## 1. Nível episódio (C0)

- [ ] 1.1 Campo `max_min_episodio` por projeto: coluna (migration 008) + schema (inteiro
  ≥ 1, default 5) + teste de criação/leitura/atualização (specs: `projetos` — Máx.
  minutos por episódio).
  Arquivos: `banco/migrations/008_max_min_episodio.sql` (novo), `backend/contratos/esquema_projeto.ts`, `backend/modulos/projetos.ts`, `testes/projetos_episodio.test.ts` (novo)

- [ ] 1.2 Prompt divide a história em episódios ≤ X min; o JSON de saída ganha
  `episodios[]` (cada um com `cenas`) e a cena ganha a coluna `episodio` (migration 009)
  gravada no INSERT; `num_cenas = Σ cenas` (specs: `enredo-cenas` — Episódios do enredo;
  `contratos-json` — Enredo).
  Arquivos: `backend/modulos/enredo.ts`, `backend/contratos/esquema_enredo.ts`, `banco/migrations/009_cena_episodio.sql` (novo), `testes/enredo_episodios.test.ts` (novo)

- [ ] 1.3 Exportar por episódio: o job `exportar` costura por grupo de `episodio`, um
  `episodio_<n>.mp4` por grupo; a exportação só roda com todos os `video.mp4` dos
  episódios presentes (specs: `export-video` — Exportação por episódio).
  Arquivos: `backend/modulos/job_exportar.ts`, `backend/servidor.ts`, `testes/export_episodio.test.ts` (novo)

- [ ] 1.4 A tela de detalhe agrupa as cenas por episódio e a tela de render/export lista
  um vídeo por episódio (specs: `telas-projeto` — Episódios no detalhe).
  Verificação na tela: gerar enredo → episódios aparecem → exportar → um `.mp4` por episódio.
  Arquivos: `frontend/src/telas/detalhe_projeto.vue`, `frontend/src/telas/render.vue` (ajuste)

## 2. Modelo Ollama como seletor (C1)

- [ ] 2.1 Helper `listar_modelos` no `api.ts` (`GET /api/modelos`) e trocar o
  `v-text-field` de modelo por `v-select` alimentado pela rota (specs: `cliente-api` —
  Modelos Ollama; `telas-projeto` — Seletor de modelo).
  Verificação na tela: o formulário mostra a lista real dos modelos do Ollama.
  Arquivos: `frontend/src/api.ts`, `frontend/src/telas/novo_projeto.vue`

## 3. Número de cenas dinâmico (C2)

- [ ] 3.1 O prompt deixa o modelo decidir o número de cenas por episódio e no total;
  `num_cenas` vira derivado (Σ cenas) e o campo sai do formulário (specs:
  `enredo-cenas` — Cenas por episódio; `telas-projeto` — Sem campo de cenas).
  Verificação na tela: gerar enredo → o nº de cenas varia com a história.
  Arquivos: `backend/modulos/enredo.ts`, `frontend/src/telas/novo_projeto.vue`, `testes/enredo_num_cenas.test.ts` (novo)

## 4. Duração por cena 3-6 s (C3)

- [ ] 4.1 O prompt devolve `duracao_s` (3-6) por cena; a cena ganha a coluna `duracao_s`
  (migration 010) gravada no INSERT; o render lê a duração da cena em vez de
  `projeto.duracao_cena_s` (specs: `enredo-cenas` — Duração por cena; `contratos-json` — Enredo).
  Arquivos: `backend/modulos/enredo.ts`, `banco/migrations/010_cena_duracao.sql` (novo), `backend/servidor.ts`, `testes/enredo_duracao.test.ts` (novo)

- [ ] 4.2 Remover o campo "Duração (s)" do formulário (o max 30 vs 6 some com isso) e
  ajustar a tipagem no `api.ts` (specs: `telas-projeto` — Sem campo de duração).
  Verificação na tela: renderizar → cada clipe respeita a duração que o modelo escolheu.
  Arquivos: `frontend/src/telas/novo_projeto.vue`, `frontend/src/api.ts` (tipagem)

## 5. Personagens como semente (C4)

- [ ] 5.1 O prompt descreve todos os personagens que falam (nome + visual + gênero); o
  JSON de enredo ganha `personagens[]`; o sync pós-geração SOMENTE adiciona os
  `falante`s novos (nunca sobrescreve o visual já editado) (specs: `personagens` —
  Personagens do enredo; `enredo-cenas` — Cast do enredo).
  Arquivos: `backend/modulos/enredo.ts`, `backend/modulos/personagens.ts`, `backend/contratos/esquema_enredo.ts`, `testes/personagens_seed.test.ts` (novo)

- [ ] 5.2 Renomear preserva o seed (o UPDATE de nome não recalcula a coluna `seed`); o
  personagem novo já recebe voz por round-robin filtrado pelo gênero (gênero derivado do
  2º caractere do id da voz, f/m) (specs: `personagens` — Voz por gênero; `voz-tts` — Gênero da voz).
  Arquivos: `backend/modulos/personagens.ts`, `backend/modulos/servico_tts.ts`, `testes/personagens_voz_genero.test.ts` (novo)

- [ ] 5.3 Nova rota de edição `PUT /api/projetos/:id/personagens/:pid` (nome +
  `descricao_visual` + voz) e a função `atualizar_personagem` + teste (specs:
  `personagens` — Edição de personagem; `cliente-api` — Atualizar personagem).
  Arquivos: `backend/servidor.ts`, `backend/modulos/personagens.ts`, `backend/contratos/esquema_personagem.ts`, `testes/personagens_editar.test.ts` (novo)

- [ ] 5.4 UI de edição de personagem (nome/visual/voz) na tela de detalhe e o helper
  `atualizar_personagem` no `api.ts` (specs: `telas-projeto` — Editar personagem;
  `cliente-api` — Atualizar personagem).
  Verificação na tela: gerar enredo → personagens criados → editar → sobrevive a uma re-geração.
  Arquivos: `frontend/src/telas/detalhe_projeto.vue`, `frontend/src/api.ts`

## 6. Descrição vira lore (C5)

- [ ] 6.1 O `v-text-field` de 200 chars vira `v-textarea` de história/lore (rótulo e
  contador maiores); schema e prompt já aguentam (specs: `telas-projeto` — Lore).
  Verificação na tela: descrição longa orienta a lore gerada.
  Arquivos: `frontend/src/telas/novo_projeto.vue`

## 7. Documento com história escrita (C6)

- [ ] 7.1 Campo `documento_historia` (string) no projeto (coluna migration 011 + schema)
  e extração de texto do upload (`.txt`/`.md` diretos; `.pdf` via Python embutido) +
  teste da extração e do save (specs: `projetos` — Documento de história;
  `contratos-json` — Projeto).
  Arquivos: `backend/modulos/documento.ts` (novo), `banco/migrations/011_documento.sql` (novo), `backend/contratos/esquema_projeto.ts`, `testes/documento.test.ts` (novo)

- [ ] 7.2 Rota de upload `POST /api/projetos/:id/documento` (aceita o arquivo, extrai o
  texto e grava) + o helper `enviar_documento` no `api.ts` + teste da rota (specs:
  `projetos` — Documento de história; `cliente-api` — Documento).
  Arquivos: `backend/servidor.ts`, `backend/modulos/documento.ts`, `frontend/src/api.ts`, `testes/documento_rota.test.ts` (novo)

- [ ] 7.3 Prompt: com documento presente, o modelo SEGMENTA a história em episódios sem
  alterar personagens nem enredo (personagens vêm do documento); descrição vazia → usa o
  documento inteiro; o formulário ganha o input de upload (specs: `enredo-cenas` —
  Documento como base; `telas-projeto` — Upload de documento).
  Verificação na tela: enviar PDF → gerar → a lore vem do documento.
  Arquivos: `backend/modulos/enredo.ts`, `frontend/src/telas/novo_projeto.vue`, `testes/enredo_documento.test.ts` (novo)

## 8. Verificação final

- [ ] 8.1 Rodar a suíte completa e conferir os cenários das specs tocadas
  (`enredo-cenas`, `personagens`, `projetos`, `export-video`, `cliente-api`,
  `telas-projeto`, `voz-tts`, `contratos-json`).
