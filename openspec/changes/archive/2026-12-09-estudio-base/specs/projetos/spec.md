## ADDED Requirements

### Requirement: Série ligada a um canal
O projeto (apresentado como "Série" na interface) SHALL ter `canal_id`, obrigatório na criação. Criar sem `canal_id` SHALL dar 400, e com um canal inexistente SHALL dar 404. O PUT SHALL NOT trocar o canal. `GET /api/projetos?canal=<id>` SHALL listar só as séries do canal, e a leitura do projeto SHALL trazer `canal_id` e `canal_nome`.

#### Scenario: Criar série no canal (teste automatizado)
- **WHEN** um projeto é criado com o `canal_id` de um canal existente e outro sem `canal_id`
- **THEN** o primeiro volta com `canal_id` e `canal_nome`, e o segundo recebe 400

#### Scenario: Listar por canal (teste automatizado)
- **WHEN** há 2 séries no canal A e 1 no canal B, e a listagem é pedida com `?canal=A`
- **THEN** a resposta traz só as 2 séries do canal A
