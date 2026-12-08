# Spec Delta

## MODIFIED Requirements

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar o prompt em pt-BR, chamar o Ollama (injetável) e validar a resposta com o contrato `RespostaEnredoOllama` antes de gravar. Cada cena do contrato SHALL ter `texto_fala` (string ≥ 1) e `falante` ("narrador" ou nome de personagem existente do projeto; projeto sem personagens exige "narrador"). Em resposta válida SHALL salvar o `enredo` no projeto e criar as cenas, substituindo as anteriores. Em resposta inválida SHALL registrar o job como `erro`, com `mensagem` em pt-BR e `sugestao`.

#### Scenario: Resposta válida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON válido
- **THEN** o `enredo` é salvo no projeto e as cenas são criadas em ordem

#### Scenario: Cena com fala (F3, teste automatizado)
- **WHEN** um Ollama fake devolve cena com `texto_fala` e `falante` válidos
- **THEN** as cenas criadas trazem `texto_fala` e `falante` na listagem `GET /api/projetos/:id/cenas`

#### Scenario: Falante inexistente (F3, teste automatizado)
- **WHEN** um Ollama fake devolve cena com `falante` que não é "narrador" nem personagem do projeto
- **THEN** o job termina em `erro` com `mensagem` em pt-BR citando o campo

#### Scenario: Resposta inválida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON inválido, como uma cena sem `descricao`
- **THEN** o job termina em `erro` com `mensagem` em pt-BR e `sugestao`

#### Scenario: Regeneração (F1 DT-5, teste automatizado)
- **WHEN** o enredo de um projeto é gerado de novo
- **THEN** as cenas anteriores são substituídas, sem histórico
