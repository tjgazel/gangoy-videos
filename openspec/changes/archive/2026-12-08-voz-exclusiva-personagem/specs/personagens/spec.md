## MODIFIED Requirements

### Requirement: Voz automática do personagem pelo VoxCPM2
Todo personagem criado ou completado pelo enredo sem voz SHALL receber uma voz do VoxCPM2 pela regra "Voz exclusiva e adequada do personagem". Sem voz livre adequada, SHALL ficar sem voz. O banco SHALL ser o das vozes do VoxCPM2 do workspace, mesmo com o motor desligado no momento. O campo `provedor_elenco` SHALL deixar de existir no contrato do projeto.

#### Scenario: Personagem novo com voz do gênero (teste automatizado)
- **WHEN** o enredo cria o personagem masculino adulto "Rui" e o workspace tem as vozes padrão
- **THEN** "Rui" é criado com `voz: "voxcpm/padrao-adulto_m1"`. Com o banco vazio, é criado sem voz

#### Scenario: Criança do enredo com voz infantil (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Léo" com `faixa_etaria: "crianca"` e o workspace tem as vozes padrão
- **THEN** "Léo" é criado com uma voz `voxcpm/padrao-crianca_m*`

#### Scenario: Voz criada pelo usuário entra no rodízio (teste automatizado)
- **WHEN** o workspace tem só uma voz desenhada pelo usuário, feminina e idosa, e o enredo cria a avó "Dita"
- **THEN** "Dita" recebe essa voz

#### Scenario: Elenco maior que as vozes (teste automatizado)
- **WHEN** o enredo cria três homens adultos num workspace só com as vozes padrão
- **THEN** dois recebem `padrao-adulto_m1` e `padrao-adulto_m2`, e o terceiro é criado sem voz

#### Scenario: Banco vazio (teste automatizado)
- **WHEN** o workspace não tem nenhuma voz do VoxCPM2
- **THEN** o personagem é criado sem voz

### Requirement: Atualização da voz do personagem
`PUT /api/projetos/:id/personagens/:personagemId` e `PATCH /api/personagens/:id` SHALL atualizar a `voz` do personagem (string não vazia) e devolvê-la; personagem inexistente SHALL responder 404 com mensagem em pt-BR. Uma voz que outro personagem do mesmo projeto ou o narrador do projeto já usa SHALL ser recusada com 409 e mensagem em pt-BR que cita o dono. Trocar a voz do narrador para a voz de um personagem do projeto SHALL ser recusado do mesmo jeito.

#### Scenario: Trocar voz (F3, teste automatizado)
- **WHEN** a `voz` de um personagem é atualizada para uma voz livre no projeto
- **THEN** a resposta traz a voz nova e a `GET` do personagem a devolve

#### Scenario: Voz vazia (F3, teste automatizado)
- **WHEN** a atualização é enviada com `voz` vazia
- **THEN** a resposta é 400 com mensagem em pt-BR citando o campo

#### Scenario: Voz já usada no projeto (teste automatizado)
- **WHEN** "Bia" recebe a voz que "Ana" usa no mesmo projeto, ou a voz do narrador
- **THEN** a resposta é 409 citando "Ana" (ou "narrador") e a voz de "Bia" não muda

#### Scenario: Mesma voz em projetos diferentes (teste automatizado)
- **WHEN** um personagem de outro projeto recebe a voz que "Ana" usa
- **THEN** a troca é aceita
