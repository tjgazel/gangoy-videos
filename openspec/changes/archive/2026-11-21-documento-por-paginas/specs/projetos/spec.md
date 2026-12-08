## MODIFIED Requirements

### Requirement: Documento fora do PUT
O PUT SHALL NOT aceitar nem alterar `documento_historia`, `documento_nome` nem o intervalo de páginas: o documento só muda pela rota própria. A leitura do projeto SHALL trazer `documento_nome`, `documento_caracteres` (do recorte), `documento_paginas_total`, `documento_pagina_inicio` e `documento_pagina_fim`, mas não o texto. Sem documento, esses campos SHALL vir nulos.

#### Scenario: PUT preserva o documento (teste automatizado)
- **WHEN** um projeto com documento recebe um PUT completo vindo da etapa Render
- **THEN** `documento_nome`, o texto e o intervalo de páginas continuam iguais

#### Scenario: Leitura com páginas (teste automatizado)
- **WHEN** um projeto recebe um PDF de 5 páginas com o intervalo 2 a 4 e é lido por `GET /api/projetos/:id`
- **THEN** a resposta traz `documento_paginas_total` 5, `documento_pagina_inicio` 2, `documento_pagina_fim` 4 e não traz o texto

## ADDED Requirements

### Requirement: Seguir o documento
O projeto SHALL ter `seguir_documento`, booleano com padrão `true`, aceito na criação e no PUT. Um PUT sem o campo SHALL manter o valor atual, e um valor não booleano SHALL dar 400.

#### Scenario: Padrão e atualização (teste automatizado)
- **WHEN** um projeto é criado sem `seguir_documento` e depois recebe um PUT com `false`
- **THEN** ele nasce com `true` e passa a ter `false`; um PUT seguinte sem o campo mantém `false`

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um PUT manda `seguir_documento: "sim"`
- **THEN** a resposta é 400 no formato de erro padrão
