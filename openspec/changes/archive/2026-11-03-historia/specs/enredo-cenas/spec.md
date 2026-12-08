## ADDED Requirements

### Requirement: Cenas ordenadas com seed determinístico
As cenas SHALL ser criadas pelo enredo em ordem 1..N (1-based, única por projeto), com `seed` = `hex(sha256(projeto_id + ":cena:" + ordem))`, e `GET /api/projetos/:id/cenas` SHALL devolvê-las ordenadas por `ordem`.

#### Scenario: Ordem e seed das cenas (F1 C-3, teste automatizado)
- **WHEN** as cenas de um projeto são criadas e listadas
- **THEN** a lista vem ordenada por `ordem`, cada `ordem` é única e o seed é hex e determinístico (mesma entrada, mesma saída)

### Requirement: Geração de enredo via Ollama
O módulo de enredo SHALL montar o prompt em pt-BR, chamar o Ollama (injetável) e validar a resposta com o contrato `RespostaEnredoOllama` antes de gravar. Em resposta válida SHALL salvar o `enredo` no projeto e criar as cenas, substituindo as anteriores. Em resposta inválida SHALL registrar o job como `erro`, com `mensagem` em pt-BR e `sugestao`.

#### Scenario: Resposta válida (F1 C-4, teste automatizado)
- **WHEN** um Ollama fake devolve JSON válido
- **THEN** o `enredo` é salvo no projeto e as cenas são criadas em ordem

#### Scenario: Resposta inválida (F1 C-4, teste automatizado)
- **WHEN** o Ollama fake devolve JSON inválido, como uma cena sem `descricao`
- **THEN** o job termina em `erro` com `mensagem` em pt-BR e `sugestao`

#### Scenario: Regeneração (F1 DT-5, teste automatizado)
- **WHEN** o enredo de um projeto é gerado de novo
- **THEN** as cenas anteriores são substituídas, sem histórico
