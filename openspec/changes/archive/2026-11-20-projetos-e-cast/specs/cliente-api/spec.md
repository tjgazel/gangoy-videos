## ADDED Requirements

### Requirement: Função de edição de personagem no cliente
O cliente SHALL expor `atualizar_personagem` (`PATCH /api/personagens/:id` com `{ nome?, descricao_visual?, genero?, voz? }` → o `Personagem` atualizado). Os tipos `Personagem` (com `genero` e `origem`) e `Cena` (com `duracao_s`) SHALL vir dos contratos compartilhados.

#### Scenario: Editar personagem (teste automatizado)
- **WHEN** `atualizar_personagem(id, { nome: "Bia" })` é chamada
- **THEN** o cliente envia `PATCH /api/personagens/:id` com esse corpo e devolve o `Personagem` com o nome novo

### Requirement: Função de modelos Ollama no cliente
O cliente SHALL expor `listar_modelos_ollama` (`GET /api/ollama/modelos` → array de `{ nome, tamanho_bytes }`), lançando `ErroApi` com `sugestao` quando a API responder 503.

#### Scenario: Ollama desligado no cliente (teste automatizado)
- **WHEN** `listar_modelos_ollama()` recebe 503 com `erro` e `sugestao`
- **THEN** lança `ErroApi` com a mesma `sugestao`

### Requirement: Função de enfileirar enredo no cliente
O cliente SHALL expor `gerar_enredo` (`POST /api/projetos/:id/gerar-enredo` → `{ jobs: [{ id, referencia }] }`).

#### Scenario: Enfileirar enredo (teste automatizado)
- **WHEN** `gerar_enredo(id)` é chamada
- **THEN** o cliente envia o `POST` e devolve os jobs com `referencia` `enredo:<id>:final`
