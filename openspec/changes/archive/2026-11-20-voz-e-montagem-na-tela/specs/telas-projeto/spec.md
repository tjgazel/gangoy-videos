## MODIFIED Requirements

### Requirement: Tela de voz
A tela "Voz" SHALL exibir o modo do projeto ("narrado" × "personagens"), a seleção da voz do narrador e, em modo "personagens", a seleção de voz por personagem (vozes de `GET /api/vozes`, com fallback pt-BR). Cada cena SHALL mostrar o texto falado, o falante, o status com progresso em tempo real via SSE, um player do `audio.wav` quando ele existir e uma ação "Sintetizar esta cena". O botão "Sintetizar pendentes" SHALL enfileirar a síntese só das cenas sem `audio.wav` ou com último job em erro. Falha ao salvar modo ou voz SHALL restaurar o valor anterior no seletor.

#### Scenario: Configuração de modo e vozes (F3, verificação na tela)
- **WHEN** o usuário abre a tela "Voz" de um projeto
- **THEN** vê o seletor de modo, a lista de vozes pt-BR para o narrador e, ao trocar para "personagens", um seletor de voz por personagem

#### Scenario: Síntese com progresso por cena (F3, verificação na tela)
- **WHEN** o usuário clica em "Sintetizar pendentes"
- **THEN** cada cena pendente mostra o status atual (pendente/executando/concluído/erro) com progresso em tempo real e, ao concluir, o player do áudio da cena

#### Scenario: Ouvir a voz de uma cena (change 6, verificação na tela)
- **WHEN** a cena tem `audio.wav` e o usuário aciona o player da linha
- **THEN** o áudio da cena toca dentro do app e, após nova síntese, o player carrega a versão nova

#### Scenario: Rollback ao falhar o salvamento (change 6, teste automatizado)
- **WHEN** o usuário troca o modo ou a voz do narrador e a API responde com erro
- **THEN** o seletor volta ao valor anterior e um alerta em pt-BR mostra a mensagem do erro

#### Scenario: Sintetizar pendentes envia só as cenas pendentes (change 6, teste automatizado)
- **WHEN** das cenas 1, 2 e 3 só a 2 não tem áudio e o usuário clica em "Sintetizar pendentes"
- **THEN** a tela pede a síntese apenas da cena 2; sem pendentes, o botão fica desabilitado

## ADDED Requirements

### Requirement: Timeline da etapa Montagem
A etapa Montagem SHALL exibir uma timeline horizontal com um item por cena, na ordem, contendo a miniatura da cena, a duração do clipe e um indicador de áudio (presente, ausente ou não exigido). Cena sem clipe SHALL aparecer marcada como faltante.

#### Scenario: Timeline com clipes (change 6, teste automatizado)
- **WHEN** a etapa Montagem recebe 3 cenas, a 2ª com áudio exigido e ausente
- **THEN** a timeline mostra 3 itens em ordem, cada um com duração, e o item 2 com o indicador de áudio ausente

#### Scenario: Timeline na tela (change 6, verificação na tela)
- **WHEN** o usuário abre a etapa Montagem de um projeto com clipes renderizados
- **THEN** vê as miniaturas lado a lado, com rolagem horizontal quando não cabem

### Requirement: Exportar na etapa Montagem
O botão "Exportar" SHALL iniciar o export e exibir o progresso do job até a conclusão. Recusa por arquivos faltantes SHALL listar as cenas e o que falta em cada uma. Ao concluir, a etapa SHALL exibir o player do `video_final.mp4`, o caminho, o tamanho e a duração; final desatualizado SHALL exibir o aviso "desatualizado — exporte de novo".

#### Scenario: Export recusado (change 6, teste automatizado)
- **WHEN** o export responde 422 com `problemas` de duas cenas
- **THEN** a etapa lista as duas cenas com o arquivo faltante e o botão volta a ficar ativo

#### Scenario: Export concluído (change 6, teste automatizado)
- **WHEN** o job de export do projeto conclui
- **THEN** a etapa recarrega o estado e mostra o player do vídeo final, o caminho e o tamanho formatado

#### Scenario: Assistir o vídeo final (change 6, verificação na tela)
- **WHEN** o usuário exporta um projeto de 2 ou 3 cenas reais e dá play no player
- **THEN** o vídeo toca dentro do app com imagem em movimento e a voz de cada cena

### Requirement: Botão Abrir pasta do vídeo final
A etapa Montagem SHALL exibir o botão "Abrir pasta" ao lado do vídeo final somente quando o app roda no Electron com a ponte `abrir_pasta`; no navegador o botão SHALL ficar oculto.

#### Scenario: Botão conforme o ambiente (change 6, teste automatizado)
- **WHEN** a etapa é montada com e sem a ponte `abrir_pasta` do Electron
- **THEN** no primeiro caso o botão aparece e chama a ponte com o caminho do vídeo final; no segundo não aparece
