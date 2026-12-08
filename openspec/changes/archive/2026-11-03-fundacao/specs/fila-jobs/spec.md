## ADDED Requirements

### Requirement: Agendador por GPU
O agendador SHALL executar no máximo um job por GPU, escolhendo a GPU com mais VRAM livre que atenda a demanda; jobs em GPUs distintas SHALL rodar em paralelo e jobs com demanda na mesma GPU SHALL rodar em série.

#### Scenario: Série e paralelo (C-6, teste automatizado)
- **WHEN** dois jobs com demanda na mesma GPU são enfileirados, e depois dois jobs em GPUs distintas (testes com job de mock)
- **THEN** o primeiro par executa em série e o segundo em paralelo

### Requirement: Prioridade interativa sobre batch
O agendador SHALL executar um job interativo antes de um job batch que esteja à frente na fila.

#### Scenario: Interativo passa na frente (C-7, teste automatizado)
- **WHEN** um job interativo é enfileirado atrás de um batch
- **THEN** o interativo executa antes

### Requirement: Falha de job estruturada
Um job que falha SHALL registrar `mensagem` e `sugestao` estruturadas, e a API SHALL devolvê-las.

#### Scenario: Registro da falha (C-8, teste automatizado)
- **WHEN** um job falha
- **THEN** o registro contém `mensagem` e `sugestao`, e a API as devolve

### Requirement: Retomada de job interrompido
Um job ativo quando o app encerra SHALL reaparecer, ao reabrir, como `interrompido`, com opção de retomar.

#### Scenario: Reabertura após encerramento (C-10, teste automatizado)
- **WHEN** o app é encerrado com um job ativo e reaberto
- **THEN** o job aparece como `interrompido` com opção de retomar

### Requirement: Monitor global da fila via SSE
O app SHALL exibir em todas as telas uma barra global com o job ativo (rótulo, progresso, GPU), um painel Fila com ações e um toast com ação ao concluir, alimentados por SSE (`/evento`), sem polling nem WebSocket.

#### Scenario: Barra, painel e toast (C-9, teste automatizado e verificação na tela)
- **WHEN** um job muda de status
- **THEN** o stream emite `job_atualizado` a cada mudança, a barra mostra o job ativo, o painel mostra a fila e, ao concluir, aparece um toast com ação
