# Tasks

> Uma tarefa por vez, teste primeiro, sem rede real nem downloads nos testes. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. CRLF: `backend/modulos/enredo.ts`, `backend/modulos/manipuladores_jobs.ts`, `frontend/src/api.ts`. Arquivos com até cerca de 300 linhas; acima disso, extraia um componente.

## 1. Backend

- [x] 1.1 Cute Cartoon e a lista de visuais
  - Modelo: sonnet
  - Cobre: visual-projeto, Visuais do projeto ("Lista com o que falta"); design D1 e D3
  - Arquivos: `backend/modulos/catalogo_modelos.ts`, `backend/modulos/visuais.ts` (novo), `backend/rotas/modelos.ts`, `testes/visuais.test.ts` (novo)
  - Teste primeiro: os quatro visuais, a Cute Cartoon no catálogo e `GET /api/visuais` com as faltas e o tamanho (o LTX como pacote).
  - Feito quando: o teste verde

- [x] 1.2 Campo `visual` no projeto
  - Modelo: sonnet
  - Cobre: visual-projeto, Aplicar o visual (os três cenários); design D2
  - Arquivos: `banco/migrations/027_projeto_visual.sql` (novo), `backend/contratos/esquema_projeto.ts`, `backend/modulos/projetos.ts`, `testes/projeto_visual.test.ts` (novo)
  - Teste primeiro: os cenários, a coluna nula num projeto existente e o POST com visual.
  - Feito quando: o teste e a suíte de projetos verdes

- [x] 1.3 Faixa de duração no enredo
  - Extra: `banco/migrations/028_cena_duracao_12.sql` recria `cenas` com o CHECK de 3 a 12 (o da 012 era 3 a 6); `testes/migration_012_013.test.ts` ajustado.
  - Modelo: sonnet
  - Cobre: visual-projeto, Faixa de duração da cena; enredo-cenas, Geração de enredo via Ollama e Duração por cena ("Cena longa com movimento suave"); design D4
  - Arquivos: `backend/modulos/visuais.ts` (`faixa_duracao`), `backend/modulos/enredo.ts`, `backend/contratos/esquema_enredo.ts`, `testes/enredo_faixa_duracao.test.ts` (novo)
  - Teste primeiro: o cenário, o prompt com a faixa do modo e o encaixe com o máximo da faixa; ajuste os testes de enredo que fixam 3 a 6.
  - Feito quando: o teste e a suíte de enredo verdes

- [x] 1.4 Faixa na edição da cena, no clipe e no projeto
  - Extra: `backend/servidor.ts` (GET do projeto devolve `duracao_min`/`duracao_max` ao lado de `projeto`), `job_video_ken_burns.ts` (teto 12) e `assinatura_cena.ts` (mesmo teto do job).
  - Modelo: sonnet
  - Cobre: edicao-cena, Edição de cena ("Duração fora da faixa"); video-por-cena, Duração do clipe da cena; visual-projeto, Faixa de duração da cena (`duracao_min`/`duracao_max` no projeto)
  - Arquivos: `backend/contratos/esquema_cena_edicao.ts`, `backend/rotas/cenas.ts`, `backend/modulos/duracao_clipe.ts`, `testes/rotas_cena_editar.test.ts`, `testes/duracao_clipe.test.ts`
  - Teste primeiro: os cenários; o clipe de 9 s com Ken Burns. Se a faixa no `GET /api/projetos/:id` pedir um sexto arquivo, crie uma tarefa antes.
  - Feito quando: os testes verdes

- [x] 1.5 Gerar a cena
  - Extra: `backend/modulos/plano_midia_cena.ts` (plano por cena extraído de `rotas/cenas.ts`, usado pelas duas rotas).
  - Modelo: sonnet
  - Cobre: edicao-cena, Gerar a cena (os dois cenários); design D5
  - Arquivos: `backend/rotas/cenas.ts`, `testes/rotas_cena_midia.test.ts` (novo)
  - Teste primeiro: os cenários, o 200 sem nada a fazer e o 409 sem inglês.
  - Feito quando: o teste verde

- [x] 1.6 Prévia do episódio com legendas
  - Feito em `backend/rotas/episodios.ts` (+ 1 linha em `servidor.ts` para o `sondar`); `video_url` aponta para `video.mp4` (sem áudio), e o áudio toca à parte.
  - Modelo: sonnet
  - Cobre: edicao-cena, Prévia do episódio com legendas; design D6
  - Arquivos: `backend/rotas/cenas.ts` (ou `backend/rotas/episodios.ts`), `backend/modulos/legenda.ts`, `testes/rotas_previa_episodio.test.ts` (novo)
  - Teste primeiro: o cenário (legendas iguais às do `.srt`), as URLs e a cena sem mídia.
  - Feito quando: o teste verde

## 2. Frontend

- [x] 2.1 Cards de visual
  - Progresso real pelo SSE (`fila.progresso_modelos`); a lista recarrega quando todos os itens concluem.
  - Modelo: sonnet
  - Cobre: visual-projeto, Visual na tela ("Visual com download"); design D8
  - Arquivos: `frontend/src/api.ts`, `frontend/src/componentes/projeto/cards_visual.vue` (novo), `testes/ui/cards_visual.test.ts` (novo)
  - Teste primeiro: os quatro cards, o destaque do escolhido, "Precisa baixar" e "Baixar agora".
  - Feito quando: o teste verde e o typecheck limpo

- [x] 2.2 Configurações com o visual e o Avançado
  - Extra: `frontend/src/componentes/projeto/avancado_configuracoes.vue` (campos técnicos; emite `personalizar` só na ação do usuário).
  - Modelo: sonnet
  - Cobre: painel-projeto, Aba Configurações (os três cenários); telas-projeto, Seletor de modo de vídeo ("Três modos e estado dos pesos")
  - Arquivos: `frontend/src/telas/projeto/aba_configuracoes.vue`, `testes/ui/aba_configuracoes.test.ts`
  - Teste primeiro: os cenários; o visual vai no corpo do salvar.
  - Feito quando: o teste verde

- [x] 2.3 Visual no wizard
  - Modelo: sonnet
  - Cobre: telas-projeto, Seletor de modo de vídeo ("Modo escolhido no wizard"); visual-projeto, Visual na tela
  - Arquivos: `frontend/src/componentes/projeto/passo_tecnica.vue`, `frontend/src/telas/novo_projeto.vue`, `testes/ui/passo_tecnica.test.ts`
  - Teste primeiro: os cards no passo Técnica, o modo de vídeo em "Avançado" e o visual no corpo da criação.
  - Feito quando: os testes de UI verdes

- [x] 2.4 Player da cena com voz e legenda
  - Extra: `frontend/src/componentes/projeto/legenda.ts` (`legenda_no_tempo`).
  - Modelo: sonnet
  - Cobre: tela-episodio, Prévia da cena com voz e legenda ("Legenda no tempo"); design D6
  - Arquivos: `frontend/src/api.ts`, `frontend/src/componentes/projeto/midia_cena.vue`, `testes/ui/midia_cena.test.ts`
  - Teste primeiro: a legenda certa em 5 s, o play que toca vídeo e áudio juntos e a fala inteira sem áudio.
  - Feito quando: o teste verde

- [x] 2.5 Card de cena simples e "Gerar cena"
  - Extra: `frontend/src/componentes/projeto/avancado_cena.vue`. Props novas do card: `previa`, `erro`, `progresso`, `duracao_min`/`duracao_max` (ligar na 2.7).
  - Modelo: sonnet
  - Cobre: tela-episodio, Card de cena simples e Gerar cena no card (os quatro cenários automatizados); design D7
  - Arquivos: `frontend/src/componentes/projeto/card_cena_edicao.vue`, `frontend/src/api.ts`, `testes/ui/card_cena_edicao.test.ts`
  - Teste primeiro: os cenários e as opções de duração pela faixa do projeto.
  - Feito quando: o teste verde

- [x] 2.6 Cabeçalho e player do episódio
  - Modelo: sonnet
  - Cobre: tela-episodio, Cabeçalho do episódio (os três cenários) e Assistir episódio ("Sequência com cena faltando")
  - Arquivos: `frontend/src/componentes/projeto/cabecalho_episodio.vue`, `frontend/src/componentes/projeto/player_episodio.vue` (novo), `testes/ui/cabecalho_episodio.test.ts`, `testes/ui/player_episodio.test.ts` (novo)
  - Teste primeiro: os cenários.
  - Feito quando: os testes verdes

- [x] 2.7 Ligar na página do episódio
  - Modelo: sonnet
  - Cobre: tela-episodio, a página com a prévia carregada e "Gerar cena" ligado
  - Arquivos: `frontend/src/telas/projeto/editar_episodio.vue`, `testes/ui/editar_episodio.test.ts`
  - Teste primeiro: a prévia carregada e repassada aos cards, "Gerar cena" aplicando os jobs e "Assistir episódio" abrindo o player.
  - Feito quando: os testes de UI verdes e o typecheck limpo

## 3. Verificação

- [x] 3.1 Suíte completa e conferência na tela
  - Conferido no Gênesis: Livro ilustrado salvo (Aquarela + Ken Burns); card simples; play com voz, vídeo e legenda; "Gerar cena" refez só o vídeo e virou "Gerar de novo"; "Assistir episódio" em sequência; duração de 3 a 12. Corrigidos na tela: bloco antigo do player com prévia, ícones em texto (agora `@mdi/js`) e o play da cena 1 no player do episódio. Sem downloads.
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela (escolher pelo card, ouvir e ver juntos, assistir antes de exportar, modo escolhido no wizard, pesos e vídeos pendentes)
  - Passos: `npx vitest run` e `npm run typecheck`; `graphify update .`; reiniciar o `npm run dev`; no Chrome, no Gênesis:
    - escolher "Livro ilustrado" (Aquarela já instalada) e gerar uma cena com "Gerar cena";
    - dar play e conferir voz e legenda;
    - usar "Assistir episódio";
    - conferir a faixa de duração.
    - **Pedir autorização ao usuário antes de qualquer download** (Cute Cartoon, RealVisXL).
  - Feito quando: suíte e typecheck verdes e os cenários conferidos

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
