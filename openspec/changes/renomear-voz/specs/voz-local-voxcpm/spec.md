## ADDED Requirements

### Requirement: Renomear voz própria
O usuário SHALL poder renomear qualquer voz VoxCPM2 do catálogo (padrão, desenhada ou clonada) pelo painel "Gerenciar vozes". A troca SHALL mudar só o nome: o id `voxcpm/<id>`, o tipo, a descrição, a semente, o gênero, a faixa e as referências de personagens e narradores SHALL ficar iguais. Nome vazio SHALL ser recusado com 400 e a mesma mensagem da criação, e voz inexistente com 404.

#### Scenario: Renomear voz desenhada (teste automatizado)
- **WHEN** `PATCH /api/vozes-locais/:id` é chamado com `{ nome: "  Bruxa da floresta  " }` numa voz desenhada usada por um personagem
- **THEN** a resposta traz a voz com o nome "Bruxa da floresta", o mesmo id, descrição e semente, e o personagem continua com `voxcpm/<id>`

#### Scenario: Nome vazio (teste automatizado)
- **WHEN** o PATCH é chamado com `{ nome: "   " }`
- **THEN** a resposta é 400 com "Informe o nome da voz." e o nome antigo fica

#### Scenario: Voz inexistente (teste automatizado)
- **WHEN** o PATCH é chamado com um id que não existe
- **THEN** a resposta é 404

#### Scenario: Voz padrão renomeada continua renomeada (teste automatizado)
- **WHEN** a voz `padrao-adulto_m1` é renomeada para "Pastor" e depois rodam a semeadura das padrão e "Restaurar vozes padrão"
- **THEN** a voz continua com o nome "Pastor" e nenhuma voz é duplicada

#### Scenario: Renomear no painel (teste automatizado)
- **WHEN** o usuário clica no lápis de uma voz em "Gerenciar vozes", troca o nome e salva
- **THEN** a API de renomear é chamada com o id sem `voxcpm/` e o nome novo, a lista é recarregada e o painel emite `vozes-alteradas`; com erro, a mensagem aparece e o campo continua aberto

#### Scenario: Nome novo nas telas (verificação na tela)
- **WHEN** o usuário renomeia uma voz em uso e fecha o painel
- **THEN** o seletor de vozes e o cartão do personagem mostram o nome novo, e a voz soa igual

### Requirement: Nome único de voz
Duas vozes VoxCPM2 SHALL NOT ter o mesmo nome, comparado sem diferenciar maiúsculas e sem os espaços das pontas. Criar uma voz desenhada ou clonada, ou renomear uma voz, com o nome de outra SHALL ser recusado com 409 "Já existe uma voz chamada <nome>." e nada é gravado. Renomear uma voz para o próprio nome SHALL ser aceito. Ao recriar uma voz padrão cujo nome já está em uso por outra voz, o sistema SHALL usar "<nome> (padrão)".

#### Scenario: Criar com nome repetido (teste automatizado)
- **WHEN** já existe a voz "Bruxa má" e o usuário cria uma voz desenhada chamada " bruxa MÁ "
- **THEN** a resposta é 409 com "Já existe uma voz chamada bruxa MÁ." e o catálogo continua com uma só "Bruxa má"

#### Scenario: Clonar com nome repetido (teste automatizado)
- **WHEN** a voz clonada é enviada com o nome de uma voz existente
- **THEN** a resposta é 409 e nenhum arquivo de referência fica na pasta de vozes

#### Scenario: Renomear para nome de outra voz (teste automatizado)
- **WHEN** a voz "Lara" é renomeada para "Narradora"
- **THEN** a resposta é 409 e "Lara" mantém o nome

#### Scenario: Renomear para o próprio nome (teste automatizado)
- **WHEN** a voz "Lara" é renomeada para "LARA"
- **THEN** a resposta é 200 e o nome passa a ser "LARA"

#### Scenario: Restaurar padrão com nome ocupado (teste automatizado)
- **WHEN** a voz padrão "Narrador" foi excluída, o usuário criou outra voz chamada "Narrador" e roda "Restaurar vozes padrão"
- **THEN** a padrão volta com o id original e o nome "Narrador (padrão)"
