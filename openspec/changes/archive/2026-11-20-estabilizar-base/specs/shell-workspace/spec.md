## ADDED Requirements

### Requirement: Console de debug só em desenvolvimento
O console de debug SHALL aparecer somente quando o app roda em modo de desenvolvimento, e seu botão de limpar SHALL exibir um ícone válido.

#### Scenario: Build de produção sem console (teste automatizado)
- **WHEN** o shell monta com `import.meta.env.DEV` falso
- **THEN** o console de debug não é renderizado

#### Scenario: Dev com console e ícone (teste automatizado)
- **WHEN** o shell monta em desenvolvimento e há logs
- **THEN** o console aparece e o botão de limpar renderiza um ícone SVG, não o texto `mdiAccount`

### Requirement: Shell e telas sem classes do Vuetify 2
Shell, barra global e telas SHALL usar apenas classes utilitárias do Vuetify 3 (por exemplo `text-body-2`, `text-white`, `flex-grow-1`), sem as do Vuetify 2 (`body-2`, `white--text`, `grow`).

#### Scenario: Nenhuma classe do Vuetify 2 (teste automatizado)
- **WHEN** o teste varre os `.vue` de `frontend/src` procurando `body-2` sem prefixo `text-`, `white--text`, a classe `grow`, `text-title-medium` e `color="medium"`
- **THEN** nenhuma ocorrência é encontrada

#### Scenario: Barra global montada sem erro (teste automatizado)
- **WHEN** a barra global monta com a fila simulada vazia e com um job
- **THEN** o texto renderizado não contém atributos vazados e o console não registra erro
