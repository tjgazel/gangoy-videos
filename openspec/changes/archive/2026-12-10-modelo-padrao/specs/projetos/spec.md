## MODIFIED Requirements

### Requirement: CRUD de projetos
A API SHALL permitir criar, listar, ler, atualizar e excluir projetos. O contrato de projeto SHALL incluir `modo_voz` (`"narrado"` | `"personagens"`, default `"narrado"`) e `voz_narrador` (string, default: voz pt-BR do motor). O projeto SHALL NOT ter modelo do Ollama: a criação ou atualização com o campo `modelo` SHALL ser rejeitada citando o campo, e as respostas SHALL NOT trazê-lo. A listagem SHALL vir ordenada por `criado_em` decrescente, e um projeto inexistente SHALL responder 404 com mensagem em pt-BR.

#### Scenario: Ciclo completo do projeto (F1 C-1, teste automatizado)
- **WHEN** um projeto é criado com título válido, lido por `GET /api/projetos/:id`, atualizado por `PUT` e excluído por `DELETE`
- **THEN** aparece na listagem ordenada por `criado_em` desc, os campos são devolvidos, a atualização é refletida e a exclusão o remove

#### Scenario: Modo de voz por projeto (F3, teste automatizado)
- **WHEN** um projeto é atualizado com `modo_voz: "personagens"` e `voz_narrador: "pm_alex"`
- **THEN** a `GET /api/projetos/:id` devolve os dois valores; `modo_voz` inválido é rejeitado citando o campo

#### Scenario: Projeto inexistente (F1 C-1, teste automatizado)
- **WHEN** `GET /api/projetos/nonexistente` é chamado
- **THEN** a resposta é 404 com mensagem em pt-BR

#### Scenario: Campo modelo rejeitado (teste automatizado)
- **WHEN** um projeto é criado com `modelo: "qualquer"` no corpo
- **THEN** a resposta é 400 citando o campo `modelo`, e a leitura de um projeto existente não traz `modelo`
