# Spec Delta

## ADDED Requirements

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
