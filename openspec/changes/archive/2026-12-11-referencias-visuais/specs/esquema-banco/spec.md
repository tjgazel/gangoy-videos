## ADDED Requirements

### Requirement: Referência aprovada no banco
A tabela `personagens` SHALL ter `referencia_rodada` (inteiro, padrão 0, nunca negativo), `referencia_indice` (nulo ou de 1 a 4), `referencia_assinatura` e `referencia_aprovada_em` (nulos sem referência aprovada). A migração SHALL só acrescentar colunas, sem mudar as linhas existentes.

#### Scenario: Banco em uso migrado (teste automatizado)
- **WHEN** um banco com fichas da versão anterior é aberto
- **THEN** as fichas continuam iguais, com `referencia_rodada` 0 e as outras três colunas nulas

#### Scenario: Índice aprovado inválido (teste automatizado)
- **WHEN** uma ficha é gravada com `referencia_indice` 5 ou `referencia_rodada` -1
- **THEN** o banco recusa a gravação

### Requirement: Tabela de candidatas de referência
A tabela `candidatas_referencia` SHALL ter uma linha por candidata da rodada atual, com chave primária (`personagem_id`, `indice`), chave estrangeira para `personagens` com exclusão em cascata, `indice` de 1 a 4 e as colunas `assinatura`, `seed` e `criada_em`.

#### Scenario: Índice inválido e cascata (teste automatizado)
- **WHEN** uma candidata é gravada com `indice` 5, e depois a série de uma ficha com candidatas é apagada
- **THEN** o banco recusa a primeira gravação, e as candidatas da ficha somem com a série
