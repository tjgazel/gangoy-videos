# projetos Specification

## Purpose
CRUD de projetos de vídeo (título, modelo Ollama, resolução, duração e número de cenas).

## Requirements

### Requirement: CRUD de projetos
A API SHALL permitir criar, listar, ler, atualizar e excluir projetos. O contrato de projeto SHALL incluir `modo_voz` (`"narrado"` | `"personagens"`, default `"narrado"`) e `voz_narrador` (string, default: voz pt-BR do motor). A listagem SHALL vir ordenada por `criado_em` decrescente, e um projeto inexistente SHALL responder 404 com mensagem em pt-BR.

#### Scenario: Ciclo completo do projeto (F1 C-1, teste automatizado)
- **WHEN** um projeto é criado com título e modelo válidos, lido por `GET /api/projetos/:id`, atualizado por `PUT` e excluído por `DELETE`
- **THEN** aparece na listagem ordenada por `criado_em` desc, os campos são devolvidos, a atualização é refletida e a exclusão o remove

#### Scenario: Modo de voz por projeto (F3, teste automatizado)
- **WHEN** um projeto é atualizado com `modo_voz: "personagens"` e `voz_narrador: "pm_alex"`
- **THEN** a `GET /api/projetos/:id` devolve os dois valores; `modo_voz` inválido é rejeitado citando o campo

#### Scenario: Projeto inexistente (F1 C-1, teste automatizado)
- **WHEN** `GET /api/projetos/nonexistente` é chamado
- **THEN** a resposta é 404 com mensagem em pt-BR

### Requirement: Alias do projeto
O sistema SHALL gerar automaticamente um alias a partir do título do projeto em
criação: minúsculo, sem acento, espaços substituídos por hífens. O alias SHALL
ser devolvido em todas as respostas da API de projetos e SHALL ser único por
workspace — em caso de colisão, o sufixo `-2`, `-3`… é acrescentado. O alias
servirá como nome da pasta `projetos/<alias>/` no workspace.

#### Scenario: Alias gerado pelo título (F2, teste automatizado)
- **WHEN** um projeto é criado com o título "Minha Série Aventura"
- **THEN** a resposta inclui `alias: "minha-serie-aventura"`

#### Scenario: Colisão de alias (F2, teste automatizado)
- **WHEN** um segundo projeto é criado com o mesmo título "Minha Série Aventura"
- **THEN** o segundo recebe `alias: "minha-serie-aventura-2"`

### Requirement: Checkpoint do projeto
O contrato de projeto SHALL incluir `checkpoint` (arquivo do checkpoint SDXL ou `null`).
Na criação sem `checkpoint`, o servidor SHALL gravar o primeiro checkpoint instalado na
ordem do catálogo, ou `null` se não houver. Com `checkpoint` nulo, o render SHALL usar o
primeiro instalado no envio. Projetos anteriores à migration SHALL ficar com `null`.

#### Scenario: Padrão no primeiro instalado (teste automatizado)
- **WHEN** um projeto é criado sem `checkpoint` e o checkpoint SDXL do catálogo está instalado
- **THEN** a resposta traz `checkpoint` igual ao arquivo desse checkpoint; sem nenhum
  instalado, traz `null`

#### Scenario: Migration preserva projetos antigos (teste automatizado)
- **WHEN** a migration `010` roda num banco com projetos já criados
- **THEN** os projetos continuam legíveis e com `checkpoint` nulo

### Requirement: Validação do checkpoint na atualização
`PUT /api/projetos/:id` SHALL aceitar `checkpoint` só com o `arquivo` de um item `checkpoint`
do catálogo, ou `null`; outro valor SHALL responder `400` citando o campo.

#### Scenario: Checkpoint fora do catálogo (teste automatizado)
- **WHEN** o projeto é atualizado com `checkpoint: "qualquer.safetensors"` fora do catálogo
- **THEN** a resposta é `400` com mensagem em pt-BR citando `checkpoint`

### Requirement: Modo de vídeo por projeto
O contrato de projeto SHALL incluir `modo_video` (`"ken_burns"` | `"movimento"`, default
`"ken_burns"`), `modelo_movimento` (`"ltx"` | `"wan"`, default `"ltx"`) e `fallback_ken_burns`
(booleano, default `true`). Projetos criados antes dos campos SHALL ler os defaults. Valor fora
da lista SHALL ser rejeitado citando o campo.

#### Scenario: Default e persistência (teste automatizado)
- **WHEN** um projeto é criado sem os campos e depois atualizado com `modo_video: "movimento"`,
  `modelo_movimento: "wan"` e `fallback_ken_burns: false`
- **THEN** a primeira leitura devolve `"ken_burns"`, `"ltx"` e `true`, e a segunda devolve os
  valores atualizados

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um projeto é atualizado com `modo_video: "slideshow"` ou `modelo_movimento: "sora"`
- **THEN** a resposta é 400 citando o campo inválido

#### Scenario: Migração de projeto existente (teste automatizado)
- **WHEN** as migrations `011` e `014` rodam num banco com projetos já gravados
- **THEN** todos ficam com `modo_video = "ken_burns"`, `modelo_movimento = "ltx"` e
  `fallback_ken_burns = 1`, e rodar a migração de novo não falha

### Requirement: Máximo de minutos por episódio
O projeto SHALL ter `max_min_episodio`, a duração alvo do episódio em minutos (tolerância de ±1), um inteiro de 3 a 10 com padrão 5, aceito na criação e no PUT. A migration 017 SHALL levar para 5 os valores antigos fora dessa faixa. Um PUT sem o campo SHALL manter o valor atual, e um valor fora da faixa SHALL dar 400. `num_cenas` SHALL aceitar qualquer total maior ou igual a 0, sem o teto antigo de 30.

#### Scenario: Padrão e atualização (teste automatizado)
- **WHEN** um projeto é criado sem `max_min_episodio` e depois recebe um PUT com 7
- **THEN** ele nasce com 5 e passa a ter 7; um PUT seguinte sem o campo mantém 7

#### Scenario: Fora da faixa (teste automatizado)
- **WHEN** um PUT manda `max_min_episodio` 2 ou 11
- **THEN** a resposta é 400 no formato de erro padrão

### Requirement: Documento fora do PUT
O PUT SHALL NOT aceitar nem alterar `documento_historia`, `documento_nome` nem o intervalo de páginas: o documento só muda pela rota própria. A leitura do projeto SHALL trazer `documento_nome`, `documento_caracteres` (do recorte), `documento_paginas_total`, `documento_pagina_inicio` e `documento_pagina_fim`, mas não o texto. Sem documento, esses campos SHALL vir nulos.

#### Scenario: PUT preserva o documento (teste automatizado)
- **WHEN** um projeto com documento recebe um PUT completo vindo da etapa Render
- **THEN** `documento_nome`, o texto e o intervalo de páginas continuam iguais

#### Scenario: Leitura com páginas (teste automatizado)
- **WHEN** um projeto recebe um PDF de 5 páginas com o intervalo 2 a 4 e é lido por `GET /api/projetos/:id`
- **THEN** a resposta traz `documento_paginas_total` 5, `documento_pagina_inicio` 2, `documento_pagina_fim` 4 e não traz o texto

### Requirement: Série ligada a um canal
O projeto (apresentado como "Série" na interface) SHALL ter `canal_id`, obrigatório na criação. Criar sem `canal_id` SHALL dar 400, e com um canal inexistente SHALL dar 404. O PUT SHALL NOT trocar o canal. `GET /api/projetos?canal=<id>` SHALL listar só as séries do canal, e a leitura do projeto SHALL trazer `canal_id` e `canal_nome`.

#### Scenario: Criar série no canal (teste automatizado)
- **WHEN** um projeto é criado com o `canal_id` de um canal existente e outro sem `canal_id`
- **THEN** o primeiro volta com `canal_id` e `canal_nome`, e o segundo recebe 400

#### Scenario: Listar por canal (teste automatizado)
- **WHEN** há 2 séries no canal A e 1 no canal B, e a listagem é pedida com `?canal=A`
- **THEN** a resposta traz só as 2 séries do canal A

### Requirement: Modo do documento
O projeto SHALL ter `modo_documento` (`"integral"` | `"resumo"` | `"inspiracao"`) e `nivel_resumo` (`"essencial"` | `"equilibrado"` | `"detalhado"`), aceitos na criação e no PUT. Na criação, o padrão de `modo_documento` SHALL ser `"resumo"` e o de `nivel_resumo` SHALL ser `"equilibrado"`. Um PUT sem o campo SHALL manter o valor atual, e um valor fora da lista SHALL dar 400 citando o campo.

#### Scenario: Padrões na criação (teste automatizado)
- **WHEN** um projeto é criado sem `modo_documento` nem `nivel_resumo`
- **THEN** ele nasce com `modo_documento` `"resumo"` e `nivel_resumo` `"equilibrado"`, e um PUT seguinte sem os campos mantém esses valores

#### Scenario: Valor inválido (teste automatizado)
- **WHEN** um PUT manda `modo_documento: "livre"` ou `nivel_resumo: "medio"`
- **THEN** a resposta é 400 no formato de erro padrão, citando o campo

#### Scenario: Escolha do modo na tela (verificação na tela)
- **WHEN** o usuário envia um PDF no wizard do projeto novo
- **THEN** o modo aparece com as opções Integral, Resumo fiel e Inspiração, com Resumo fiel marcado, e o nível de resumo aparece só com o Resumo fiel

### Requirement: Migração do modo
A migration SHALL gravar `"integral"` nos projetos que tinham `seguir_documento` ligado e `"inspiracao"` nos que o tinham desligado.

#### Scenario: Projetos antigos mantêm o comportamento (teste automatizado)
- **WHEN** a migration roda num banco com um projeto com `seguir_documento` 1 e outro com 0
- **THEN** o primeiro fica com `modo_documento` `"integral"` e o segundo com `"inspiracao"`
