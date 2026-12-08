# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Revisão do plano no Roteiro`
- TO: `### Requirement: Revisão do plano na aba Plano`

- FROM: `### Requirement: Aprovar e pedir ajuste no Roteiro`
- TO: `### Requirement: Aprovar e pedir ajuste na aba Plano`

- FROM: `### Requirement: Replanejar no Roteiro`
- TO: `### Requirement: Replanejar na aba Plano`

## MODIFIED Requirements

### Requirement: Revisão do plano na aba Plano
Com plano gravado, a aba Plano da história SHALL mostrar o resumo geral num campo de texto e cada episódio com título e resumo editáveis (e momentos, um por linha, sem documento). Sem documento, SHALL ter "Acrescentar episódio" e "Remover" nos episódios sem cenas (antes da aprovação, em todos). "Salvar plano" SHALL gravar as edições; com edições não salvas, a tela SHALL avisar ao sair. Antes da aprovação, SHALL mostrar o aviso "Revise o plano e aprove para gerar o episódio 1."

#### Scenario: Editar e salvar (teste automatizado)
- **WHEN** com o plano mockado de 2 episódios, o usuário muda o resumo geral e o título do episódio 2 e clica em "Salvar plano"
- **THEN** a API recebe o enredo novo e os 2 episódios com o título novo

#### Scenario: Acrescentar e remover (teste automatizado)
- **WHEN** num plano sem documento e não aprovado, o usuário acrescenta um episódio e remove o primeiro
- **THEN** "Salvar plano" manda a lista com os números refeitos a partir de 1

#### Scenario: Retomar depois (verificação na tela)
- **WHEN** o usuário edita o plano, salva, fecha o app e abre o projeto de novo
- **THEN** o projeto abre na aba Plano da história com as edições e o botão de aprovar

#### Scenario: Acrescentar depois da aprovação (teste automatizado)
- **WHEN** num plano aprovado sem documento o episódio 1 tem cenas e os episódios 2 e 3 não
- **THEN** os episódios 2 e 3 têm "Remover", o 1 não, e há "Acrescentar episódio"

### Requirement: Aprovar e pedir ajuste na aba Plano
Antes da aprovação, a aba Plano da história SHALL ter "Aprovar e gerar o episódio 1", que salva edições pendentes, chama a aprovação e leva à aba Episódios. "Gerar o plano de novo" SHALL abrir um diálogo com o campo opcional "O que a IA deve mudar?" e o aviso de que o plano atual e as cenas serão substituídos. Gerar um episódio, ou gerá-lo de novo, SHALL ficar na tela do episódio.

#### Scenario: Aprovar (teste automatizado)
- **WHEN** o plano não está aprovado e o usuário clica em "Aprovar e gerar o episódio 1"
- **THEN** a tela chama a aprovação e vai para a aba Episódios, com o episódio 1 na coluna Cenas

#### Scenario: Ajuste com instrução (teste automatizado)
- **WHEN** o usuário abre "Gerar o plano de novo", escreve "Menos episódios" e confirma
- **THEN** a tela chama a geração do enredo com essa instrução

#### Scenario: Botões por episódio (teste automatizado)
- **WHEN** o plano aprovado tem o episódio 1 concluído e os episódios 2 e 3 pendentes
- **THEN** a tela do episódio 1 tem "Gerar de novo este episódio", a do 2 tem "Gerar este episódio" habilitado e a do 3 o tem desabilitado

### Requirement: Replanejar na aba Plano
Num projeto sem documento, com o último episódio gerado concluído e episódios restantes, a aba Plano da história SHALL ter "Replanejar os próximos episódios", que abre um diálogo com o campo opcional "Para onde a história deve ir?" e o aviso de que os episódios ainda não gerados serão substituídos. A lista nova aparece na revisão do plano, editável antes de gerar o próximo episódio.

#### Scenario: Replanejar com instrução (teste automatizado)
- **WHEN** o usuário abre "Replanejar os próximos episódios", escreve uma instrução e confirma
- **THEN** a tela chama o replanejamento com a instrução

#### Scenario: Novela que cresce (verificação na tela)
- **WHEN** o usuário conclui o episódio 1 de uma história livre e replaneja pedindo mais episódios
- **THEN** o kanban mostra o episódio 1 em Concluído e os episódios novos em Planejado

### Requirement: Seletor de modo de vídeo e vídeos pendentes
A aba Configurações e o passo Técnica do wizard SHALL ter o seletor de modo de vídeo com
"Ken Burns", "LTX-Video (leve)" e "Wan 2.2 5B (qualidade)", todos habilitados. Com LTX ou Wan,
a aba Configurações SHALL mostrar o chip dos pesos, o botão "Instalar pesos (X GB)" se faltar algo
(baixa só ao clique, com progresso) e a opção "Usar Ken Burns se faltar memória de vídeo".
"Gerar vídeos" na tela do episódio SHALL ficar desabilitado sem cena pendente ou sem os pesos.

#### Scenario: Três modos e estado dos pesos (teste automatizado)
- **WHEN** a aba Configurações recebe um projeto em `movimento`/`wan` e o pacote `wan` `parcial`
- **THEN** o seletor mostra "Wan 2.2 5B (qualidade)", o chip indica pesos faltando e o botão mostra
  o tamanho que falta

#### Scenario: Modo movimento desabilitado (verificação na tela)
- **WHEN** o usuário abre a aba Configurações
- **THEN** "Ken Burns" está selecionado e nenhum dos três modos aparece desabilitado ou com "em breve"

#### Scenario: Instalar pesos pela tela (verificação na tela)
- **WHEN** o usuário escolhe "LTX-Video (leve)" e clica em "Instalar pesos (X GB)"
- **THEN** a barra avança arquivo por arquivo e, no fim, o chip mostra os pesos instalados

#### Scenario: Gerar vídeos pendentes (verificação na tela)
- **WHEN** há cenas do episódio com imagem e sem vídeo e o usuário clica em "Gerar vídeos"
- **THEN** só essas cenas mostram progresso de vídeo e terminam com o player

#### Scenario: Modo escolhido no wizard (verificação na tela)
- **WHEN** o usuário cria um projeto escolhendo "Wan 2.2 5B (qualidade)" no passo Técnica
- **THEN** a aba Configurações do projeto novo mostra esse modo selecionado

## REMOVED Requirements

### Requirement: Tela de detalhe do projeto
**Reason**: o stepper de etapas sai; o projeto abre no painel com abas.
**Migration**: painel-projeto, "Painel com abas".

### Requirement: Tela de renderização
**Reason**: a etapa Render deixa de ser tela própria.
**Migration**: estilo e checkpoint na aba Configurações; geração na tela do episódio ("Cabeçalho do episódio", "Ações no card da cena").

### Requirement: Tela de voz
**Reason**: a etapa Voz deixa de ser tela própria.
**Migration**: modo de voz e narrador na aba Configurações; voz por personagem na aba Personagens; síntese na tela do episódio.

### Requirement: Detalhe do projeto abre com o estado de voz
**Reason**: o carregamento passa a ser o do painel e o da tela do episódio.
**Migration**: painel-projeto e tela-episodio, com o store do projeto atual.

### Requirement: Tela de renderização sem texto vazado
**Reason**: a tela Render deixa de existir.
**Migration**: nenhuma; os testes da tela do episódio cobrem a renderização dos cards.

### Requirement: Etapa Montagem com exportação
**Reason**: a exportação passa a ser por episódio, na tela do episódio.
**Migration**: tela-episodio, "Vídeo final do episódio".

### Requirement: Progresso por cena nas etapas Render e Voz
**Reason**: as etapas Render e Voz saem.
**Migration**: tela-episodio, "Ações no card da cena".

### Requirement: Storyboard na etapa Render
**Reason**: a grade de cenas passa para a tela do episódio.
**Migration**: tela-episodio, "Cenas em cards completos".

### Requirement: Checkpoint na etapa Render
**Reason**: o checkpoint passa para a aba Configurações.
**Migration**: painel-projeto, "Aba Configurações".

### Requirement: Thumbnail no card da etapa Cenas
**Reason**: a etapa Cenas sai.
**Migration**: tela-episodio, "Cenas em cards completos".

### Requirement: Card de cena com vídeo na etapa Render
**Reason**: o vídeo da cena fica no card da tela do episódio.
**Migration**: tela-episodio, "Cenas em cards completos".

### Requirement: Timeline da etapa Montagem
**Reason**: a linha do tempo passa a ser por episódio.
**Migration**: tela-episodio, "Vídeo final do episódio".

### Requirement: Exportar na etapa Montagem
**Reason**: a exportação passa a ser por episódio.
**Migration**: tela-episodio, "Vídeo final do episódio".

### Requirement: Botão Abrir pasta do vídeo final
**Reason**: o botão vai para a tela do episódio e para a aba Vídeos finais.
**Migration**: tela-episodio, "Vídeo final do episódio"; painel-projeto, "Aba Vídeos finais".

### Requirement: Roteiro acompanha a geração do enredo
**Reason**: a etapa Roteiro sai.
**Migration**: painel-projeto, "Aba Plano da história"; tela-episodio, "Episódio sem cenas".

### Requirement: Cenas agrupadas por episódio
**Reason**: as cenas passam a ser vistas por episódio, na tela do episódio.
**Migration**: painel-projeto, "Kanban de episódios"; tela-episodio.

### Requirement: Montagem por episódio
**Reason**: a montagem passa para a tela de cada episódio.
**Migration**: tela-episodio, "Vídeo final do episódio"; painel-projeto, "Aba Vídeos finais".

### Requirement: Linha do tempo da Montagem por episódio
**Reason**: a linha do tempo já é a do episódio.
**Migration**: tela-episodio, "Vídeo final do episódio".

### Requirement: Páginas no card do episódio
**Reason**: o card do episódio passa a ser o do kanban.
**Migration**: painel-projeto, "Card de episódio no kanban".

### Requirement: Tela de edição do episódio
**Reason**: substituída pela tela do episódio em página única.
**Migration**: tela-episodio.

### Requirement: Lore editável no Roteiro
**Reason**: a ideia passa para a aba Configurações.
**Migration**: painel-projeto, "Aba Configurações".

### Requirement: Arquivos da montagem
**Reason**: os arquivos aparecem junto de cada vídeo final.
**Migration**: tela-episodio, "Vídeo final do episódio"; painel-projeto, "Aba Vídeos finais".

### Requirement: Concluir o episódio no Roteiro
**Reason**: concluir passa para a tela do episódio.
**Migration**: tela-episodio, "Dados do episódio".

### Requirement: Memória no card do episódio
**Reason**: a memória passa para a tela do episódio.
**Migration**: tela-episodio, "Dados do episódio".

### Requirement: Vozes do episódio conforme o modo
**Reason**: a seção passa a fazer parte dos dados do episódio.
**Migration**: tela-episodio, "Dados do episódio".
