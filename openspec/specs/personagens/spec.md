# personagens Specification

## Purpose
Fichas visuais de personagem com seed determinístico, únicas por projeto.

## Requirements

### Requirement: Personagens com seed determinístico
A API SHALL criar personagens com `nome` obrigatório e, opcionalmente, `descricao_visual` (padrão vazio, para o modelo descrever depois), `genero` (`feminino` | `masculino` | nulo) e `voz` (id de voz do motor). Todo personagem SHALL ter `origem`: `usuario`, quando criado pela API, ou `modelo`, quando criado pelo enredo; a origem não muda depois. O servidor SHALL calcular o `seed` como `hex(sha256(projeto_id + ":" + nome))`, com 64 caracteres, na criação, e o seed SHALL ser imutável depois disso. O mesmo `projeto_id` e `nome` SHALL sempre produzir o mesmo seed, e o `nome` SHALL ser único no projeto. A `voz` é string livre; a lista de vozes é informativa (padrão DT-7).

#### Scenario: Seed na resposta e idempotência (F1 C-2, teste automatizado)
- **WHEN** um personagem é criado
- **THEN** a resposta traz `seed` hex de 64 caracteres; o mesmo `projeto_id` + `nome` gera o mesmo seed e nomes diferentes geram seeds diferentes

#### Scenario: Voz na criação (F3, teste automatizado)
- **WHEN** um personagem é criado com `voz: "pf_dora"`
- **THEN** a resposta traz `voz: "pf_dora"`; sem o campo, `voz` é nulo

#### Scenario: Semente só com o nome (teste automatizado)
- **WHEN** um personagem é criado só com `{ nome: "Ana" }`
- **THEN** a resposta traz `descricao_visual: ""`, `genero: null` e `origem: "usuario"`

#### Scenario: Nome duplicado (F1 C-2, teste automatizado)
- **WHEN** um `POST` usa um `nome` já existente no projeto
- **THEN** a resposta é 409 com mensagem em pt-BR

#### Scenario: Exclusão isolada (F1 C-2, teste automatizado)
- **WHEN** um personagem é excluído
- **THEN** as cenas e os outros personagens não são afetados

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

### Requirement: Edição de personagem
`PATCH /api/personagens/:id` SHALL atualizar qualquer subconjunto de `nome`, `descricao_visual`, `descricao_visual_en`, `genero` e `voz` e devolver `{ personagem }`. Corpo vazio ou com chave desconhecida SHALL responder 400 citando o campo. Personagem inexistente SHALL responder 404, e um nome já usado por outro personagem do projeto SHALL responder 409, ambos com mensagem em pt-BR. Ao renomear, o `seed` SHALL ser preservado e as cenas do projeto cujo `falante` era o nome antigo SHALL passar a usar o nome novo.

#### Scenario: Renomear preserva o seed (teste automatizado)
- **WHEN** o `nome` de um personagem que fala em uma cena é alterado por `PATCH`
- **THEN** o novo nome é gravado, o `seed` continua o mesmo e o `falante` da cena passa a ser o nome novo

#### Scenario: Edição parcial (teste automatizado)
- **WHEN** o `PATCH` envia só `{ descricao_visual: "capa vermelha" }`
- **THEN** só a descrição muda e os demais campos continuam iguais

#### Scenario: Erros de edição (teste automatizado)
- **WHEN** o `PATCH` envia corpo vazio, usa um id inexistente ou um nome já usado no projeto
- **THEN** as respostas são 400, 404 e 409, respectivamente, com mensagem em pt-BR

#### Scenario: Ficha em inglês editada (teste automatizado)
- **WHEN** o `PATCH` envia `{ descricao_visual_en: "red cape" }`
- **THEN** só a ficha em inglês muda, e a ficha em português continua igual

### Requirement: Cast semeado e completado pelo modelo
O enredo SHALL devolver os personagens que falam (`nome`, `descricao_visual`, `genero`). Na sincronização, comparando nomes sem diferenciar maiúsculas e sem espaços nas pontas, o sistema SHALL:
- criar o personagem que ainda não existe, com `origem: "modelo"`;
- completar a semente (personagem com `descricao_visual` vazia) com o visual e, se ainda não tiver, o gênero;
- nunca sobrescrever um personagem com `descricao_visual` preenchida.

#### Scenario: Semente completada pelo modelo (teste automatizado)
- **WHEN** o projeto tem a semente "Ana", sem visual, e o Ollama fake descreve "Ana" com visual e `genero: "feminino"`
- **THEN** "Ana" passa a ter esse visual, o gênero feminino e uma voz feminina, e mantém `origem: "usuario"` e o mesmo seed

#### Scenario: Re-geração não sobrescreve (teste automatizado)
- **WHEN** o enredo é gerado de novo e o modelo devolve um personagem já existente, com visual editado, usando um visual diferente, e mais um personagem novo
- **THEN** o visual editado é mantido e o personagem novo é o único criado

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

### Requirement: Tipos de ficha
Cada ficha do projeto SHALL ter um tipo: `personagem` (padrão), `objeto` ou `cenario`. Objetos e cenários SHALL ter nome, `descricao_visual`, `descricao_visual_en`, seed e origem, sem gênero nem voz. O nome SHALL ser único no projeto entre todos os tipos. A API de personagens SHALL devolver o tipo e aceitá-lo na criação.

#### Scenario: Criar objeto pela API (teste automatizado)
- **WHEN** o cliente cria a ficha "Ovo" com tipo `objeto` e visual
- **THEN** a resposta traz o tipo `objeto`, sem gênero nem voz, e o objeto não entra na escolha automática de voz

#### Scenario: Nome repetido entre tipos (teste automatizado)
- **WHEN** já existe o personagem "Léo" e o cliente cria o cenário "Léo"
- **THEN** a API responde 409 citando o nome repetido

### Requirement: Faixa etária da ficha de personagem
A ficha de tipo `personagem` SHALL ter `faixa_etaria` (`crianca`, `adulto`, `idoso` ou nula, tratada como adulto). A API de personagens SHALL devolvê-la e aceitá-la na criação e na edição; objetos e cenários SHALL ficar sem faixa. Mudar a faixa SHALL não trocar a voz já escolhida.

#### Scenario: Editar a faixa (teste automatizado)
- **WHEN** o cliente edita o personagem "Léo" com `faixa_etaria: "crianca"`
- **THEN** a resposta traz a faixa nova e a voz continua a mesma

### Requirement: Referência visual na ficha
A API de personagens SHALL devolver, em cada ficha de qualquer tipo, o campo `referencia` com: se há referência aprovada, a URL dela (com versão para o cache), o índice aprovado, se está desatualizada, as candidatas da rodada atual (índice e URL) e se há candidatas sendo geradas. Ficha sem nada SHALL vir com `aprovada: false` e lista vazia. O campo SHALL ser só de leitura: a edição da ficha SHALL recusar `referencia` com 400.

#### Scenario: Ficha sem referência (teste automatizado)
- **WHEN** a lista de personagens de uma série nova é lida
- **THEN** cada ficha traz `referencia` com `aprovada: false`, URL nula e nenhuma candidata

#### Scenario: Edição não aceita o campo (teste automatizado)
- **WHEN** o `PATCH` da ficha envia `referencia`
- **THEN** a resposta é 400 citando o campo

### Requirement: Referência acompanha a ficha
A referência e as candidatas SHALL ficar presas ao id da ficha, não ao nome: renomear a ficha SHALL manter a referência aprovada e as candidatas, e as cenas SHALL continuar consultando a mesma referência pelo nome novo.

#### Scenario: Renomear mantém a referência (teste automatizado)
- **WHEN** a personagem "Ana", com referência aprovada e presente na cena 2, passa a se chamar "Ana Clara"
- **THEN** a ficha continua com a mesma referência aprovada, e a cena 2 consulta a referência da "Ana Clara"
