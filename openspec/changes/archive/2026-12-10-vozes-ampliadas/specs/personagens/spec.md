## MODIFIED Requirements

### Requirement: Voz automática do personagem pelo VoxCPM2
Todo personagem criado ou completado pelo enredo sem voz SHALL receber uma voz do VoxCPM2 pela regra "Voz exclusiva e adequada do personagem", com o conjunto do idioma do canal da série. Sem voz livre adequada, SHALL reaproveitar a voz adequada menos usada no projeto; só fica sem voz quando não existe nenhuma voz do gênero, da faixa e do idioma. O banco SHALL ser o das vozes do VoxCPM2 do workspace, mesmo com o motor desligado no momento. O campo `provedor_elenco` SHALL deixar de existir no contrato do projeto.

#### Scenario: Personagem novo com voz do gênero (teste automatizado)
- **WHEN** o enredo cria o personagem masculino adulto "Rui" e o workspace tem as vozes padrão
- **THEN** "Rui" é criado com `voz: "voxcpm/padrao-adulto_m1"`. Com o banco vazio, é criado sem voz

#### Scenario: Criança do enredo com voz infantil (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Léo" com `faixa_etaria: "crianca"` e o workspace tem as vozes padrão
- **THEN** "Léo" é criado com uma voz `voxcpm/padrao-crianca_m*`

#### Scenario: Série de canal em inglês (teste automatizado)
- **WHEN** o enredo de uma série de canal `en` cria a personagem feminina adulta "Mary"
- **THEN** "Mary" é criada com `voz: "voxcpm/padrao-en_adulto_f1"`

#### Scenario: Voz criada pelo usuário entra na escolha automática (teste automatizado)
- **WHEN** o workspace tem só uma voz desenhada pelo usuário, feminina e idosa, e o enredo cria a avó "Dita", em canal `pt` ou `en`
- **THEN** "Dita" recebe essa voz

#### Scenario: Elenco maior que as vozes (teste automatizado)
- **WHEN** o enredo cria cinco homens adultos num workspace só com as vozes padrão
- **THEN** quatro recebem `padrao-adulto_m1` a `padrao-adulto_m4`, e o quinto reaproveita `padrao-adulto_m1`

#### Scenario: Banco vazio (teste automatizado)
- **WHEN** o workspace não tem nenhuma voz do VoxCPM2
- **THEN** o personagem é criado sem voz
