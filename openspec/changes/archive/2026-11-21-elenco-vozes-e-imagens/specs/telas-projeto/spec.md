# Spec Delta

## ADDED Requirements

### Requirement: Modo de voz no wizard
O passo Técnica do wizard SHALL ter o seletor "Vozes", com as opções "Um narrador" (`narrado`) e "Uma voz por personagem" (`personagens`). Enquanto o usuário não mexer no seletor, o padrão SHALL ser `personagens` quando houver semente ou documento, e `narrado` nos outros casos. O valor escolhido SHALL ir em `modo_voz` no `criar_projeto`.

#### Scenario: Padrão conforme o elenco (teste automatizado)
- **WHEN** o usuário adiciona uma semente no passo Ideia e depois a remove, sem mexer no seletor
- **THEN** o seletor mostra "Uma voz por personagem" e, depois de remover, "Um narrador"

#### Scenario: Escolha do usuário prevalece (teste automatizado)
- **WHEN** há semente, o usuário escolhe "Um narrador" e clica em "Criar"
- **THEN** `criar_projeto` recebe `modo_voz: 'narrado'`

### Requirement: Linha do tempo da Montagem por episódio
Com mais de um episódio, a linha do tempo da etapa Montagem SHALL agrupar os clipes sob o cabeçalho "Episódio N · título". Com um só, SHALL ficar como hoje.

#### Scenario: Grupos na linha do tempo (teste automatizado)
- **WHEN** a Montagem recebe 5 cenas, 3 no episódio 1 e 2 no episódio 2
- **THEN** a linha do tempo mostra dois grupos, com 3 e 2 miniaturas, na ordem
