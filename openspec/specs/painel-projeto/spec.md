# painel-projeto Specification

## Purpose
Painel de um projeto aberto: kanban de episódios pelos passos de cada episódio e as abas de personagens, plano da história, vídeos finais e configurações, na largura toda da tela.

## Requirements

### Requirement: Painel com abas
`/projetos/:id` SHALL abrir o painel do projeto, com o título, um resumo (documento ou ideia, número de episódios, minutos por episódio) e as abas Episódios (`/episodios`), Personagens (`/personagens`), Plano da história (`/plano`), Vídeos finais (`/videos`) e Configurações (`/configuracoes`). Sem plano gravado ou com o plano não aprovado, SHALL abrir em Plano da história; senão, em Episódios. O layout SHALL ocupar a largura toda.

#### Scenario: Abre no kanban com o plano aprovado (teste automatizado)
- **WHEN** o usuário abre `/projetos/:id` de um projeto com o plano aprovado
- **THEN** a rota vira `/projetos/:id/episodios` e a aba Episódios fica ativa

#### Scenario: Abre no plano antes da aprovação (teste automatizado)
- **WHEN** o projeto tem o plano gravado e não aprovado
- **THEN** a rota vira `/projetos/:id/plano`

#### Scenario: Rotas antigas (teste automatizado)
- **WHEN** o usuário abre `/projetos/:id/roteiro`, `/cenas`, `/voz`, `/render` ou `/montagem`
- **THEN** é levado ao painel: `/plano` para roteiro, `/videos` para montagem e `/episodios` para as demais

### Requirement: Kanban de episódios
A aba Episódios SHALL mostrar as colunas Planejado, Cenas, Mídia, Vídeo, Final e Concluído, com o total de cada uma. Cada episódio SHALL ficar na primeira coluna cujo passo não está completo: sem cenas → Planejado; cenas sendo escritas, pela metade ou com erro → Cenas; voz ou imagem faltando ou desatualizada → Mídia; vídeo de cena → Vídeo; vídeo final ausente ou desatualizado → Final; concluído → Concluído. O kanban não edita nada.

#### Scenario: Coluna pelo estado (teste automatizado)
- **WHEN** o episódio 1 tem 66 cenas, todas com voz e nenhuma com imagem, e o 2 não tem cenas
- **THEN** o card 1 fica em Mídia e o 2 em Planejado

#### Scenario: Escrita das cenas com erro (teste automatizado)
- **WHEN** o episódio 1 tem estado `erro` na listagem e nenhuma cena
- **THEN** o card fica em Cenas, com o selo "Erro"

#### Scenario: Concluído (teste automatizado)
- **WHEN** o episódio tem `concluido: true`
- **THEN** o card fica em Concluído, mesmo com mídia desatualizada

### Requirement: Card de episódio no kanban
O card SHALL mostrar o número e o título, as páginas do documento quando houver, a contagem de cenas e a duração, o progresso do passo atual (em Mídia, "voz 12/66 · imagem 0/66"), o selo "Gerando" com job ativo do episódio e "Erro" com a mensagem do último job com erro. O próximo episódio a trabalhar SHALL ter destaque. Clicar no card SHALL abrir `/projetos/:id/episodios/:n`. A coluna Planejado SHALL mostrar os 5 primeiros e "+N", que expande a lista.

#### Scenario: Erro no card (teste automatizado)
- **WHEN** o último job do episódio 1 terminou em erro com "acima do teto"
- **THEN** o card mostra "Erro" e a mensagem, e clicar nele abre `/projetos/:id/episodios/1`

#### Scenario: Planejado recolhido (teste automatizado)
- **WHEN** 46 episódios estão em Planejado
- **THEN** a coluna mostra 5 cards e "+41"; clicar em "+41" mostra todos

### Requirement: Kanban fluido
As colunas SHALL dividir a largura disponível, com largura mínima de 220 px; sem espaço, o kanban SHALL rolar na horizontal e, abaixo de 600 px de largura, as colunas SHALL ficar empilhadas.

#### Scenario: Tela larga (verificação na tela)
- **WHEN** o usuário abre a aba Episódios numa tela de 1920 px
- **THEN** as 6 colunas aparecem lado a lado, ocupando a largura toda

### Requirement: Aba Configurações
A aba SHALL reunir, num formulário com "Salvar", à vista: o título, a ideia, o visual (cards), o modo de voz, a voz do narrador (`seletor_voz`) e a seção Formato. Em "Avançado", recolhido: o modo de vídeo ("Ken Burns" ou "Wan 2.2 14B") e, com o Wan 2.2 14B, a opção "Usar Ken Burns se faltar memória de vídeo". A aba SHALL NOT ter campo de modelo do Ollama. O documento e as páginas SHALL aparecer só para leitura. Uma ideia diferente SHALL pedir confirmação de que o plano e as cenas serão gerados de novo e, confirmada, gerar o enredo.

#### Scenario: Salvar o modo de vídeo (teste automatizado)
- **WHEN** o usuário abre "Avançado", troca o modo de vídeo para "Wan 2.2 14B" e salva
- **THEN** o projeto é gravado com `modo_video` `movimento` e `visual` `personalizado`

#### Scenario: Ideia nova (teste automatizado)
- **WHEN** o usuário muda a ideia, salva e confirma o aviso
- **THEN** o projeto é gravado com a ideia nova e a geração do enredo é chamada

#### Scenario: Avançado recolhido (teste automatizado)
- **WHEN** o usuário abre a aba
- **THEN** vê os cards de visual e a seção Formato e não vê o modo de vídeo até abrir "Avançado"; aberto o "Avançado", não há campo de modelo do Ollama

### Requirement: Aba Plano da história
A aba SHALL ter o que hoje está no Roteiro sobre o plano:
- o progresso enquanto o job de enredo roda, e o erro com "Gerar de novo";
- o resumo geral e os episódios editáveis (`plano_roteiro`);
- "Aprovar e gerar o episódio 1" e "Gerar o plano de novo", com o campo de ajuste;
- sem documento, "Replanejar os próximos episódios", nas mesmas condições de hoje.

#### Scenario: Aprovar (teste automatizado)
- **WHEN** o plano não está aprovado e o usuário clica em "Aprovar e gerar o episódio 1"
- **THEN** as edições pendentes são salvas, a aprovação é chamada e a tela vai para a aba Episódios

#### Scenario: Erro do enredo (teste automatizado)
- **WHEN** o último job de enredo do projeto terminou em erro
- **THEN** a aba mostra a mensagem e a sugestão, e "Gerar de novo" chama a geração do enredo

### Requirement: Aba Vídeos finais
A aba SHALL listar os episódios com vídeo final exportado, cada um com o player, o aviso de desatualizado, os arquivos de legenda e áudio gravados ao lado (`.srt`, `.vtt`, `.m4a`) e "Abrir pasta" no Electron. Sem nenhum vídeo final, SHALL dizer que o vídeo é exportado na tela do episódio.

#### Scenario: Dois finais (teste automatizado)
- **WHEN** os episódios 1 e 2 têm vídeo final e o 2 está desatualizado
- **THEN** a aba mostra os dois players, e só o 2 traz o aviso de desatualizado

### Requirement: Duração do episódio editável
A duração do episódio SHALL ser o campo de minutos (3 a 10) da forma, no editor da seção Formato. Com documento, salvar um valor diferente SHALL pedir confirmação de que a divisão do documento em episódios muda e que o plano e as cenas serão gerados de novo; confirmado, SHALL gravar e gerar o enredo. Sem documento, SHALL gravar e avisar que vale para os episódios ainda não gerados.

#### Scenario: Sem documento (teste automatizado)
- **WHEN** o usuário muda a duração de 5 para 8 na seção Formato de um projeto sem documento e salva
- **THEN** o projeto é gravado com `duracao_min` 8 no formato, sem gerar o enredo, e aparece o aviso dos episódios ainda não gerados

#### Scenario: Com documento (teste automatizado)
- **WHEN** o usuário muda a duração num projeto com documento, salva e confirma
- **THEN** o projeto é gravado com a duração nova e a geração do enredo é chamada; cancelar não grava nada

### Requirement: Seção Formato na aba Configurações
A seção Formato SHALL mostrar a cópia do formato da série no mesmo editor da tela Formatos (seções, selo de origem em cada campo), com o nome do formato de origem ou "origem apagada". "Recarregar de um formato" SHALL listar os prontos e os da biblioteca e, depois de uma confirmação de que a cópia atual será substituída, gravar com `recarregar_formato_id`.

#### Scenario: Editar a cópia (teste automatizado)
- **WHEN** o usuário muda o tom na seção Formato e salva
- **THEN** o PUT leva o formato com o tom novo, e o selo do tom passa a "você"

#### Scenario: Recarregar com confirmação (teste automatizado)
- **WHEN** o usuário escolhe "Recarregar de um formato" › Lista/Top N e confirma, e depois repete e cancela
- **THEN** o primeiro grava com `recarregar_formato_id` `pronto:lista` e o editor mostra os dados de Lista; o cancelado não grava nada

#### Scenario: Seção Formato na tela (verificação na tela)
- **WHEN** o usuário abre Configurações de uma série criada com Documental narrado
- **THEN** vê a seção Formato com "Documental narrado" como origem, os selos "pronto" nos campos e o botão "Recarregar de um formato"

### Requirement: Apagar série na aba Configurações
A aba Configurações SHALL ter, abaixo do formulário e fora dele, a seção "Apagar série" com um botão destrutivo. A confirmação SHALL dizer o título, quantos episódios saem, que a mídia da série sai do disco com os áudios gerados nela, que as vozes ficam (citando as da série, que passam a ficar sem dono), quantos jobs serão cancelados e que não há como desfazer. Confirmado, o app SHALL apagar a série e ir para a visão geral do canal; um erro SHALL aparecer na seção, sem sair da tela.

#### Scenario: Confirmar e voltar ao canal (teste automatizado)
- **WHEN** o usuário clica em "Apagar série" e confirma
- **THEN** a confirmação mostrou episódios, áudios, as vozes que ficam e o aviso de que não há desfazer, a API de exclusão recebeu o id da série, e a rota passa a ser `/canais/<canal_id>/visao-geral`

#### Scenario: Cancelar não apaga (teste automatizado)
- **WHEN** o usuário abre a confirmação e cancela
- **THEN** a API de exclusão não é chamada e a aba continua aberta

#### Scenario: Apagar pela tela (verificação na tela)
- **WHEN** no Chrome, o usuário apaga uma série com episódios, áudios e uma voz gerada para ela
- **THEN** volta à visão geral do canal, a série some das séries recentes e da aba Séries, e a voz continua no "Gerenciar vozes", sem aviso de uso
