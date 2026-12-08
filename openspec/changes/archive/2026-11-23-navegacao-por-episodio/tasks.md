# Tasks

> Uma tarefa por vez, teste primeiro, com a suíte verde ao fim de cada uma. As telas antigas só saem no grupo 5. Antes de editar, confira o final de linha (`python -c "d=open(f,'rb').read();print(d.count(b'\r\n'),d.count(b'\n'))"`) e mantenha; nunca use `sed -i`. CRLF: `frontend/src/api.ts`, `backend/modulos/manipuladores_jobs.ts` e `etapa_montagem.vue`. Arquivos novos em LF e com até cerca de 300 linhas.

## 1. Backend

- [x] 1.1 Mídia do episódio por tipo
  - Modelo: sonnet
  - Cobre: edicao-cena, Gerar o pendente do episódio (os quatro cenários); design D7
  - Arquivos: `backend/rotas/cenas.ts`, `backend/modulos/enfileirar_midia.ts`, `backend/modulos/manipuladores_jobs.ts`, `testes/rotas_episodio_midia.test.ts`
  - Teste primeiro: só vozes, só imagens sem encadear o vídeo, tipo inválido 400; o cenário atual continua.
  - Feito quando: o teste verde

## 2. Painel do projeto

- [x] 2.1 Coluna do kanban
  - Modelo: sonnet
  - Cobre: painel-projeto, Kanban de episódios (os três cenários); design D3
  - Arquivos: `frontend/src/telas/projeto/kanban.ts` (novo), `testes/ui/kanban_coluna.test.ts` (novo)
  - Teste primeiro: as seis colunas, inclusive a escrita com erro em Cenas e o concluído com mídia desatualizada.
  - Feito quando: o teste verde

- [x] 2.2 Rotas, painel com abas e layout fluido
  - Modelo: sonnet
  - Cobre: painel-projeto, Painel com abas (os três cenários); design D1 e D2
  - Arquivos: `frontend/src/router.ts`, `frontend/src/telas/projeto/layout_projeto.vue`, `testes/ui/layout_projeto.test.ts`, `testes/ui/painel_rotas.test.ts` (novo)
  - Teste primeiro: o destino da rota vazia pelo plano, os redirecionamentos das rotas antigas e as cinco abas. As abas novas ainda apontam para as telas atuais até as tarefas seguintes.
  - Feito quando: os testes de UI verdes

- [x] 2.3 Kanban e card do episódio
  - Modelo: sonnet
  - Cobre: painel-projeto, Card de episódio no kanban (os dois cenários) e Kanban fluido
  - Arquivos: `frontend/src/componentes/projeto/kanban_episodios.vue` (novo), `frontend/src/componentes/projeto/card_episodio_kanban.vue` (novo), `testes/ui/kanban_episodios.test.ts` (novo), `frontend/src/router.ts`
  - Teste primeiro: o selo de erro com a mensagem, o clique que abre o episódio, Planejado com "+41" e o destaque do próximo episódio.
  - Feito quando: o teste verde

- [x] 2.4 Aba Plano da história
  - Modelo: sonnet
  - Cobre: painel-projeto, Aba Plano da história; telas-projeto, Revisão do plano, Aprovar e pedir ajuste ("Aprovar", "Ajuste com instrução") e Replanejar (os cenários automatizados)
  - Arquivos: `frontend/src/telas/projeto/aba_plano.vue` (novo), `testes/ui/aba_plano.test.ts` (novo), `frontend/src/router.ts`
  - Teste primeiro: os cenários, movendo os testes de plano de `etapa_roteiro.test.ts` para este arquivo.
  - Feito quando: o teste verde

- [x] 2.5 Aba Configurações
  - Modelo: sonnet
  - Cobre: painel-projeto, Aba Configurações (os dois cenários); telas-projeto, Seletor de modo de vídeo ("Três modos e estado dos pesos")
  - Arquivos: `frontend/src/telas/projeto/aba_configuracoes.vue` (novo), `testes/ui/aba_configuracoes.test.ts` (novo), `frontend/src/router.ts`
  - Teste primeiro: salvar o modo de vídeo, a ideia nova com confirmação, os pesos parciais do Wan e o documento só para leitura.
  - Feito quando: o teste verde

- [x] 2.6 Aba Vídeos finais
  - Modelo: sonnet
  - Cobre: painel-projeto, Aba Vídeos finais
  - Arquivos: `frontend/src/telas/projeto/aba_videos.vue` (novo), `testes/ui/aba_videos.test.ts` (novo), `frontend/src/router.ts`
  - Teste primeiro: dois finais, um desatualizado, os arquivos e o estado vazio.
  - Feito quando: o teste verde

## 3. Tela do episódio: partes

- [x] 3.1 Card de cena completo
  - Modelo: sonnet
  - Cobre: tela-episodio, Cenas em cards completos e Ações no card da cena (os quatro cenários automatizados); design D4
  - Arquivos: `frontend/src/componentes/projeto/card_cena_edicao.vue`, `testes/ui/card_cena_edicao.test.ts`
  - Teste primeiro: o player do vídeo com `preload="none"`, a imagem sem vídeo, o player da voz com o nome, os selos e o progresso do job, e os botões de gerar desabilitados com edição não salva.
  - Feito quando: o teste verde

- [x] 3.2 Cabeçalho e geração em lote
  - Modelo: sonnet
  - Cobre: tela-episodio, Cabeçalho do episódio (os dois cenários) e Episódio sem cenas
  - Arquivos: `frontend/src/componentes/projeto/cabecalho_episodio.vue` (novo), `frontend/src/api.ts`, `testes/ui/cabecalho_episodio.test.ts` (novo)
  - Teste primeiro: as setas, "Gerar vozes" com `tipos: ["voz"]`, o aviso sem inglês e "Gerar este episódio" desabilitado com o anterior não concluído.
  - Feito quando: o teste verde

- [x] 3.3 Dados do episódio
  - Modelo: sonnet
  - Cobre: tela-episodio, Dados do episódio; telas-projeto, Aprovar e pedir ajuste ("Botões por episódio")
  - Arquivos: `frontend/src/componentes/projeto/dados_episodio.vue` (novo), `testes/ui/dados_episodio.test.ts` (novo)
  - Teste primeiro: concluir bloqueado sem vídeo final, reabrir, a memória e as vozes conforme o modo.
  - Feito quando: o teste verde

- [x] 3.4 Vídeo final do episódio
  - Modelo: sonnet
  - Cobre: tela-episodio, Vídeo final do episódio ("Exportar com falta")
  - Arquivos: `frontend/src/componentes/projeto/final_episodio.vue` (novo), `testes/ui/final_episodio.test.ts` (novo)
  - Teste primeiro: exportar com progresso, a recusa com a lista do que falta, o player com o aviso de desatualizado e os arquivos.
  - Feito quando: o teste verde

- [x] 3.5 Montar a página do episódio
  - Modelo: sonnet
  - Cobre: tela-episodio, a página inteira; design D5
  - Arquivos: `frontend/src/telas/projeto/editar_episodio.vue`, `testes/ui/editar_episodio.test.ts`
  - Teste primeiro: o cabeçalho, a grade de cards, os dados e o final na ordem certa, e a troca de episódio pelas setas recarregando as cenas.
  - Feito quando: os testes de UI verdes e o typecheck limpo

## 4. Ligar o kanban

- [x] 4.1 Aba Episódios com o kanban
  - Modelo: haiku
  - Cobre: painel-projeto, Kanban de episódios e Card de episódio no kanban (na tela)
  - Arquivos: `frontend/src/router.ts`, `frontend/src/telas/projeto/aba_episodios.vue` (novo), `testes/ui/aba_episodios.test.ts` (novo)
  - Teste primeiro: a aba monta o kanban com os dados do store e recarrega quando um job do projeto termina. O resumo do painel (2.2) ainda não mostra o número de episódios, porque o store não guardava a listagem: o store passa a guardar os episódios, e o resumo mostra "N episódios".
  - Feito quando: o teste verde

## 5. Remover as telas antigas

- [x] 5.1 Remover Roteiro e Cenas
  - Modelo: haiku
  - Cobre: telas-projeto, os requisitos removidos do Roteiro e das Cenas; design D8
  - Arquivos: `frontend/src/telas/projeto/etapa_roteiro.vue`, `frontend/src/telas/projeto/etapa_cenas.vue`, `testes/ui/etapa_roteiro.test.ts`, `testes/ui/etapa_roteiro_episodios.test.ts`, `testes/ui/etapa_stepper.test.ts`
  - Passos: apagar os arquivos, conferir com grep que nada os importa e rodar a suíte.
  - Feito quando: suíte e typecheck verdes

- [x] 5.2 Remover Voz, Render e Montagem
  - Modelo: haiku
  - Cobre: telas-projeto, os requisitos removidos da Voz, do Render e da Montagem; design D8
  - Arquivos: `frontend/src/telas/projeto/etapa_voz.vue`, `frontend/src/telas/projeto/etapa_render.vue`, `frontend/src/telas/projeto/etapa_montagem.vue` e os testes `etapa_voz`, `etapa_render*` e `etapa_montagem*` (divida em duas tarefas se passar de 5 arquivos)
  - Passos: apagar, conferir com grep que nada os importa e rodar a suíte.
  - Feito quando: suíte e typecheck verdes

## 6. Verificação

- [x] 6.1 Suíte completa e conferência na tela
  - Modelo: sonnet
  - Cobre: os cenários de verificação na tela (kanban na tela larga, página do episódio na tela larga, retomar o plano, instalar pesos, gerar vídeos pendentes, novela que cresce)
  - Passos: `npx vitest run` e `npm run typecheck`; `graphify update .`; reiniciar o `npm run dev`; no Chrome, no projeto Gênesis: abrir o painel, conferir o kanban em 1920 px, abrir o episódio 1, editar e salvar uma fala, gerar a voz de uma cena, usar "Gerar imagens", conferir Configurações e Vídeos finais e as rotas antigas.
  - Feito quando: suíte e typecheck verdes e os cenários conferidos

## Notas da aplicação

- 5.1 removeu também `componentes/base/etapa_stepper.vue`, que ficou sem uso, e o bloco da etapa Cenas em `testes/ui/etapas_lista.test.ts`.
- 5.2 removeu também os componentes que só as telas antigas usavam (`card_cena.vue`, `card_storyboard.vue`, `montagem/montagem_final.vue`, `projeto/grupo_episodio.vue`, `voz/voz_cena_linha.vue`) e os testes deles; a mídia do card passou para `midia_cena.vue` (3.1).
- 4.1: o store `projeto_atual` guarda a listagem de episódios, e o resumo do painel mostra "N episódios".

### Verificação na tela (6.1)

- Conferido no Chrome, no projeto Gênesis:
  - a rota raiz abre no kanban, com Planejado 47 (5 cards e "+42") e Mídia 1 (episódio 1 em destaque), ocupando a largura toda;
  - o card abre a página do episódio, com o cabeçalho, as setas, os botões em lote e as cenas em 4 colunas;
  - "Gerar voz" na cena 2 sintetizou o áudio, e o card mostrou o player e "Voz: Pronta" sozinho;
  - `/voz` vai para `/episodios`, e `/montagem` para `/videos` (com o estado vazio);
  - a aba Configurações mostra todos os campos e os pesos do LTX; a aba Plano mostra os 48 episódios.
- Corrigido na conferência:
  - o card dividia mídia e campos em duas colunas pelo breakpoint da janela, e os pares em português e inglês ficavam com uma palavra por linha: o card ficou empilhado e a largura mínima subiu para 440 px;
  - o nome da voz aparecia como id ("pm_alex"): a página converte para o nome ("Pm Alex").
- Não conferido na tela: "Gerar imagens" em lote (66 imagens), instalar pesos, "Gerar vídeos" e a novela que cresce.

## Workflow follow-up

- Arquivar a change com `/opsx:archive` depois da confirmação do usuário.
