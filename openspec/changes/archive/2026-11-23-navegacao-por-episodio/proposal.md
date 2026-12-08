# Proposal

## Why

A navegação do projeto é organizada pelo projeto inteiro, e não pelo episódio em que o usuário trabalha:
- **Stepper de etapas:** soma todos os episódios ("Cenas 66/66" é só o episódio 1; "Montagem 0/48" é o projeto todo).
- **Episódios escondidos:** a lista fica no fim da etapa Roteiro.
- **Campos do projeto espalhados:** são editados em quatro telas diferentes.
- **Largura fixa:** o layout tem 960 px e não aproveita a tela.

Com 48 episódios no Gênesis, o usuário não sabe onde está nem para onde ir.

## What Changes

- **Painel do projeto:** substitui o stepper, na largura toda, com as abas Episódios, Personagens, Plano da história, Vídeos finais e Configurações.
- **Kanban de episódios:** é a aba principal.
  - As colunas são Planejado, Cenas, Mídia (voz e imagens), Vídeo, Final e Concluído.
  - A coluna sai do estado real do episódio, sem arrastar e sem aprovação manual.
  - O kanban não edita nada; clicar no card abre a tela do episódio.
- **Tela do episódio:** página única, o único lugar onde o episódio é editado.
  - Navegação para o episódio anterior e o seguinte.
  - Geração em lote: "Gerar o que falta", "Gerar vozes", "Gerar imagens" e "Gerar vídeos".
  - As cenas em cards completos numa grade fluida. Cada card tem o vídeo com play (ou a imagem), o player da voz, o falante, a fala, os pares Imagem e Movimento em português e inglês (com os botões de tradução) e os botões Salvar, Gerar voz, Gerar imagem, Gerar vídeo e Pedir à IA.
  - No fim da página, os dados do episódio (resumo, vozes, memória, concluir) e o vídeo final (linha do tempo, exportar, player, arquivos).
- **Aba Configurações:** título, ideia, modelo, estilo, checkpoint, modo de voz, narrador, modo de vídeo e pesos, num só lugar. O documento aparece só para leitura.
- **Aba Plano da história:** recebe o que hoje fica no Roteiro sobre o plano.
- **Aba Vídeos finais:** lista os vídeos exportados por episódio.
- **Backend:** a rota de mídia do episódio aceita `tipos` (`voz`, `imagem`, `video`) para a geração por tipo.
- **BREAKING (rotas):** as rotas das etapas `roteiro`, `cenas`, `voz`, `render` e `montagem` passam a redirecionar para o lugar novo.

## Capabilities

### New Capabilities
- `painel-projeto`: painel com abas, kanban de episódios, configurações, plano da história e vídeos finais.
- `tela-episodio`: tela de um episódio em página única, com cenas em cards completos, geração em lote, dados do episódio e vídeo final.

### Modified Capabilities
- `telas-projeto`: saem os requisitos das etapas Roteiro, Cenas, Voz, Render e Montagem como telas e a antiga tela de edição do episódio. O plano e o seletor de modo de vídeo mudam de lugar.
- `edicao-cena`: a mídia do episódio aceita `tipos`.

## Impact

- **Frontend:**
  - `router.ts` e `layout_projeto.vue`, que vira o painel;
  - componentes novos para o kanban, as abas e as partes da tela do episódio;
  - reaproveitamento de `plano_roteiro.vue`, `card_cena_edicao.vue`, `memoria_episodio.vue`, `dialogo_replanejar.vue`, `seletor_voz.vue`, `campo_bilingue.vue` e `aviso_sem_ingles.vue`;
  - as telas `etapa_*.vue` e `editar_episodio.vue` são substituídas, e os testes de UI delas são reescritos.
- **Backend:** só o parâmetro `tipos` em `POST /api/projetos/:id/episodios/:n/midia` e o `encadear_video` no job de imagem.
- **Fora do escopo:**
  - arrastar cards entre colunas e aprovação manual de cenas;
  - mudar o wizard de novo projeto e a lista de projetos;
  - outras mudanças no backend.
