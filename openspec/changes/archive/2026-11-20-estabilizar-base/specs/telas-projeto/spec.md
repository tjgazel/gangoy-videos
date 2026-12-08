## ADDED Requirements

### Requirement: Detalhe do projeto abre com o estado de voz
A tela de detalhe SHALL carregar projeto, personagens, cenas, estado de render e estado de voz pelo cliente da API e SHALL sair do estado "Carregando…". O indicador de vozes prontas SHALL considerar as cenas do estado de voz (todas com áudio presente).

#### Scenario: Detalhe carrega sem TypeError (teste automatizado)
- **WHEN** a tela de detalhe monta com a API simulada devolvendo estado de voz `{ alias, cenas }`
- **THEN** o conteúdo do projeto aparece, o texto "Carregando projeto…" some e nenhum erro é registrado

#### Scenario: Detalhe abre no app real (verificação na tela)
- **WHEN** o usuário abre um projeto com enredo gerado
- **THEN** vê personagens e cenas, sem ficar preso em "Carregando…" e sem erro no console

### Requirement: Tela de renderização sem texto vazado
A tela "Render" SHALL renderizar avisos e lista de cenas sem exibir texto de atributos de template (como `data-testid=` ou `:title=`) e SHALL usar apenas classes de layout do Vuetify 3.

#### Scenario: Render sem lixo (teste automatizado)
- **WHEN** a tela Render monta com a API simulada, sem LoRAs e com cenas
- **THEN** o texto renderizado não contém `data-testid=` nem `:title=`, e o aviso de LoRAs e a lista de cenas aparecem

#### Scenario: Render limpa no app real (verificação na tela)
- **WHEN** o usuário abre a tela Render de um projeto
- **THEN** nenhum texto de atributo aparece na tela
