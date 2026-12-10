## ADDED Requirements

### Requirement: Checkpoint padrão do projeto
O contrato de projeto SHALL incluir `checkpoint` (arquivo do checkpoint SDXL ou `null`).
Na criação sem `checkpoint`, o servidor SHALL gravar o primeiro checkpoint instalado na
ordem do catálogo, ou `null` se não houver. Com `checkpoint` nulo, o render SHALL usar o
primeiro instalado no envio.

#### Scenario: Padrão no primeiro instalado (teste automatizado)
- **WHEN** um projeto é criado sem `checkpoint` e o checkpoint SDXL do catálogo está instalado
- **THEN** a resposta traz `checkpoint` igual ao arquivo desse checkpoint; sem nenhum
  instalado, traz `null`

### Requirement: Modo de vídeo do projeto
O contrato de projeto SHALL incluir `modo_video` (`"ken_burns"` | `"movimento"`, default
`"ken_burns"`), `modelo_movimento` (`"ltx"` | `"wan"`, default `"ltx"`) e `fallback_ken_burns`
(booleano, default `true`). Valor fora
da lista SHALL ser rejeitado citando o campo.

#### Scenario: Default e persistência (teste automatizado)
- **WHEN** um projeto é criado sem os campos e depois atualizado com `modo_video: "movimento"`,
  `modelo_movimento: "wan"` e `fallback_ken_burns: false`
- **THEN** a primeira leitura devolve `"ken_burns"`, `"ltx"` e `true`, e a segunda devolve os
  valores atualizados

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um projeto é atualizado com `modo_video: "slideshow"` ou `modelo_movimento: "sora"`
- **THEN** a resposta é 400 citando o campo inválido

## MODIFIED Requirements

### Requirement: Máximo de minutos por episódio
O projeto SHALL ter `max_min_episodio`, a duração alvo do episódio em minutos (tolerância de ±1), um inteiro de 3 a 10 com padrão 5, aceito na criação e no PUT. Um PUT sem o campo SHALL manter o valor atual, e um valor fora da faixa SHALL dar 400. `num_cenas` SHALL aceitar qualquer total maior ou igual a 0, sem o teto antigo de 30.

#### Scenario: Padrão e atualização (teste automatizado)
- **WHEN** um projeto é criado sem `max_min_episodio` e depois recebe um PUT com 7
- **THEN** ele nasce com 5 e passa a ter 7; um PUT seguinte sem o campo mantém 7

#### Scenario: Fora da faixa (teste automatizado)
- **WHEN** um PUT manda `max_min_episodio` 2 ou 11
- **THEN** a resposta é 400 no formato de erro padrão

## REMOVED Requirements

### Requirement: Migração do modo
**Reason**: A migração 040 deixa de existir; o esquema nasce de `001_esquema.sql` já com `modo_documento` e sem `seguir_documento`.
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).

### Requirement: Checkpoint do projeto
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Checkpoint padrão do projeto".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).

### Requirement: Modo de vídeo por projeto
**Reason**: O texto citava migrações antigas, que deixam de existir com o esquema único `001_esquema.sql`; o comportamento continua no requisito "Modo de vídeo do projeto".
**Migration**: Nenhuma; um banco das migrações antigas é guardado ao lado e trocado por um novo (requisito "Banco antigo guardado" de `esquema-banco`).
