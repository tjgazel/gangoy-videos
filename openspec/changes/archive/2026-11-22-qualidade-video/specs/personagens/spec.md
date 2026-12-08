# Spec Delta

## MODIFIED Requirements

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
