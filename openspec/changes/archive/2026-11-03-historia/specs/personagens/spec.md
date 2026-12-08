## ADDED Requirements

### Requirement: Personagens com seed determinístico
A API SHALL criar personagens (`nome` + `descricao_visual`) e SHALL calcular no servidor o `seed` como `hex(sha256(projeto_id + ":" + nome))`, com 64 caracteres, imutável. O mesmo `projeto_id` e `nome` SHALL sempre produzir o mesmo seed, e o `nome` SHALL ser único no projeto.

#### Scenario: Seed na resposta e idempotência (F1 C-2, teste automatizado)
- **WHEN** um personagem é criado
- **THEN** a resposta traz `seed` hex de 64 caracteres; o mesmo `projeto_id` + `nome` gera o mesmo seed e nomes diferentes geram seeds diferentes

#### Scenario: Nome duplicado (F1 C-2, teste automatizado)
- **WHEN** um `POST` usa um `nome` já existente no projeto
- **THEN** a resposta é 409 com mensagem em pt-BR

#### Scenario: Exclusão isolada (F1 C-2, teste automatizado)
- **WHEN** um personagem é excluído
- **THEN** as cenas e os outros personagens não são afetados
