## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: Edição de personagem
`PATCH /api/personagens/:id` SHALL atualizar qualquer subconjunto de `nome`, `descricao_visual`, `genero` e `voz` e devolver `{ personagem }`. Corpo vazio ou com chave desconhecida SHALL responder 400 citando o campo. Personagem inexistente SHALL responder 404, e um nome já usado por outro personagem do projeto SHALL responder 409, ambos com mensagem em pt-BR. Ao renomear, o `seed` SHALL ser preservado e as cenas do projeto cujo `falante` era o nome antigo SHALL passar a usar o nome novo.

#### Scenario: Renomear preserva o seed (teste automatizado)
- **WHEN** o `nome` de um personagem que fala em uma cena é alterado por `PATCH`
- **THEN** o novo nome é gravado, o `seed` continua o mesmo e o `falante` da cena passa a ser o nome novo

#### Scenario: Edição parcial (teste automatizado)
- **WHEN** o `PATCH` envia só `{ descricao_visual: "capa vermelha" }`
- **THEN** só a descrição muda e os demais campos continuam iguais

#### Scenario: Erros de edição (teste automatizado)
- **WHEN** o `PATCH` envia corpo vazio, usa um id inexistente ou um nome já usado no projeto
- **THEN** as respostas são 400, 404 e 409, respectivamente, com mensagem em pt-BR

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

### Requirement: Voz automática do personagem do enredo
Todo personagem criado ou completado pelo enredo que esteja sem voz SHALL receber uma voz pela regra de voz por gênero; com o banco de vozes vazio, SHALL ficar sem voz.

#### Scenario: Personagem novo com voz do gênero (teste automatizado)
- **WHEN** o enredo cria o personagem masculino "Rui" e o banco tem `pf_dora` e `pm_alex`
- **THEN** "Rui" é criado com `voz: "pm_alex"`; com o banco vazio, é criado sem voz
