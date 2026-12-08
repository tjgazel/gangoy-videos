# Design

## Context

- **Layout atual:** `layout_projeto.vue` é um `v-container` de 960 px com o stepper da pipeline. As rotas filhas são `roteiro`, `personagens`, `cenas`, `voz`, `render`, `episodios/:n` e `montagem`.
- **Telas grandes:** `etapa_roteiro.vue` (655 linhas) junta ideia, plano, lista de episódios, concluir, memória e replanejar. `etapa_render.vue`, `etapa_voz.vue` e `etapa_montagem.vue` trabalham com o projeto inteiro.
- **Estado de mídia por cena:** o store `projeto_atual` já guarda `estado_render` e `estado_voz` por cena. A listagem de episódios traz `estado`, `cenas`, `concluido`, `memoria`, `paginas` e `final {existe, desatualizado}`.
- **Encadeamento do vídeo:** o vídeo da cena entra quando o job `render_imagem` conclui (`imagem_encadeada`, em `manipuladores_jobs.ts`).

## Decisions

**D1 · Rotas.**
- Filhas de `/projetos/:id`: `episodios`, `personagens`, `plano`, `videos`, `configuracoes` e `episodios/:n`.
- A rota vazia decide o destino pela listagem: sem plano ou plano não aprovado (`plano_aprovado_em` nulo) vai para `plano`; senão, para `episodios`.
- `roteiro` → `plano`, `montagem` → `videos`, e `cenas`, `voz` e `render` → `episodios`. Os redirecionamentos ficam para não quebrar atalhos e o histórico.

**D2 · Layout fluido.** `v-container fluid`, sem `max-width`. As grades usam CSS grid com `repeat(auto-fill, minmax(X, 1fr))`: 220 px nas colunas do kanban e 440 px nos cards de cena (com 360 px os pares em português e inglês ficavam estreitos demais). Descartado: breakpoints do Vuetify (`v-col cols`), que fixam o número de colunas por faixa e deixam sobra em telas muito largas.

**D3 · Coluna do kanban.**
- Uma função pura, `coluna_do_episodio`, em `frontend/src/telas/projeto/kanban.ts`, recebe o episódio da listagem e as cenas dele com o estado de voz e de render, e devolve a coluna.
- A ordem de avaliação é: concluído, estado `andamento`/`erro` ou job de enredo ativo, sem cenas, mídia, vídeo e final.
- A voz exigida segue a regra atual (`audio_exigido`: só cena com fala).
- Descartado: calcular a coluna no backend. Os dados já estão no cliente, e uma rota nova não acrescentaria nada.

**D4 · Card de cena completo.**
- `card_cena_edicao.vue` ganha o player do vídeo (ou a imagem), o player da voz, os selos de estado e o progresso do job da cena, que hoje estão em `etapa_render` e `etapa_voz`.
- Os campos, os pares em português e inglês e "Pedir à IA" continuam como estão.
- As mídias vêm por `url_midia`, com versão por `mtime`.
- Descartado: painel lateral de cena. O usuário quer tudo no card.

**D5 · Tela do episódio em partes.** `editar_episodio.vue` vira a página e monta:
- `cabecalho_episodio.vue`: setas, resumo dos passos, ações em lote e aviso sem inglês;
- a grade de `card_cena_edicao`;
- `dados_episodio.vue`: resumo, vozes, memória, concluir e reabrir;
- `final_episodio.vue`: linha do tempo, exportar, player e arquivos.

Cada parte fica com até cerca de 300 linhas.

**D6 · Abas.**
- `aba_plano.vue`: a parte de plano do `etapa_roteiro`, mais o progresso e o erro do enredo, reaproveitando `plano_roteiro` e `dialogo_replanejar`.
- `aba_configuracoes.vue`: os campos de `passo_tecnica`, `voz_config` e as opções de render (checkpoint, modo de vídeo e pesos), mais a ideia com o aviso de gerar de novo.
- `aba_videos.vue`: o player, o aviso e os arquivos de cada episódio exportado, vindos do `etapa_montagem`.
- Personagens continua com `etapa_personagens.vue`.

**D7 · Mídia por tipo.**
- `POST /episodios/:n/midia` aceita o corpo `{ tipos?: ('voz' | 'imagem' | 'video')[] }`, validado por zod; vazio ou ausente significa os três.
- O plano por cena só liga `fazer_voz`, `fazer_imagem` e `fazer_video` dos tipos pedidos.
- Sem `video` nos tipos, o job de imagem leva `encadear_video: false`, e `imagem_encadeada` respeita esse parâmetro.
- "Gerar vídeos" manda só `video`: entram as cenas com imagem em dia e vídeo faltando ou desatualizado.

**D8 · Remoção.** `etapa_roteiro`, `etapa_cenas`, `etapa_voz`, `etapa_render` e `etapa_montagem` saem, junto com os testes de UI delas. Os comportamentos ficam cobertos pelos testes novos de abas, kanban e tela do episódio.

## Risks / Trade-offs

- **Muitas cenas na página:** com 66 cenas por episódio, a tela tem muitos players. Os players de vídeo usam `preload="none"` e só a miniatura (poster), para a página não baixar 66 vídeos ao abrir.
- **Reescrita grande de testes de UI:** as tarefas são pequenas e feitas uma por vez, e a suíte precisa continuar verde ao fim de cada uma; as telas antigas só saem no fim.
- **Requisitos com texto antigo:** "Prévia de voz no seletor" e "Dono da voz" ainda citam a "etapa Voz". O seletor do narrador passa para Configurações e o dos personagens fica no card de personagem; o texto desses requisitos fica para um ajuste posterior.
