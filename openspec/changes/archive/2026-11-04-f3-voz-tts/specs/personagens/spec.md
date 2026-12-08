# Spec Delta

## MODIFIED Requirements

### Requirement: Personagens com seed determinístico
A API SHALL criar personagens (`nome` + `descricao_visual`, e opcionalmente `voz` — id de voz do motor) e SHALL calcular no servidor o `seed` como `hex(sha256(projeto_id + ":" + nome))`, com 64 caracteres, imutável. O mesmo `projeto_id` e `nome` SHALL sempre produzir o mesmo seed, e o `nome` SHALL ser único no projeto. A `voz` é string livre; a lista de vozes é informativa (padrão DT-7).

#### Scenario: Seed na resposta e idempotência (F1 C-2, teste automatizado)
- **WHEN** um personagem é criado
- **THEN** a resposta traz `seed` hex de 64 caracteres; o mesmo `projeto_id` + `nome` gera o mesmo seed e nomes diferentes geram seeds diferentes

#### Scenario: Voz na criação (F3, teste automatizado)
- **WHEN** um personagem é criado com `voz: "pf_dora"`
- **THEN** a resposta traz `voz: "pf_dora"`; sem o campo, `voz` é nulo

#### Scenario: Nome duplicado (F1 C-2, teste automatizado)
- **WHEN** um `POST` usa um `nome` já existente no projeto
- **THEN** a resposta é 409 com mensagem em pt-BR

#### Scenario: Exclusão isolada (F1 C-2, teste automatizado)
- **WHEN** um personagem é excluído
- **THEN** as cenas e os outros personagens não são afetados

## ADDED Requirements

### Requirement: Atualização da voz do personagem
`PUT /api/projetos/:id/personagens/:personagemId` SHALL atualizar a `voz` do personagem (string não vazia) e devolvê-la; personagem inexistente SHALL responder 404 com mensagem em pt-BR.

#### Scenario: Trocar voz (F3, teste automatizado)
- **WHEN** a `voz` de um personagem é atualizada para `pm_santa`
- **THEN** a resposta traz `voz: "pm_santa"` e a `GET` do personagem a devolve

#### Scenario: Voz vazia (F3, teste automatizado)
- **WHEN** a atualização é enviada com `voz` vazia
- **THEN** a resposta é 400 com mensagem em pt-BR citando o campo
