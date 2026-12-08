## ADDED Requirements

### Requirement: Executor de jobs por GPU
O backend SHALL executar os jobs pendentes da fila persistida por um `ExecutorJobs` com um worker por recurso (GPU ou `compartilhada`): no máximo um job por recurso, recursos distintos em paralelo, e em cada recurso o próximo job SHALL ser o pendente interativo mais antigo, ou, sem interativo, o batch mais antigo. Um job sem manipulador registrado para o seu `nome` SHALL terminar em `erro` com mensagem em pt-BR.

#### Scenario: Série na mesma GPU e paralelo entre GPUs (teste automatizado)
- **WHEN** dois jobs da GPU `0` e um job da GPU `1` são enfileirados com manipuladores falsos controlados pelo teste
- **THEN** os dois jobs da GPU `0` nunca estão `executando` ao mesmo tempo e o job da GPU `1` executa em paralelo ao primeiro

#### Scenario: Interativo antes de batch (teste automatizado)
- **WHEN** a GPU está ocupada, um job batch e depois um interativo são enfileirados nela
- **THEN** ao liberar a GPU o interativo começa antes do batch

#### Scenario: Job sem manipulador (teste automatizado)
- **WHEN** um job com `nome` desconhecido é enfileirado
- **THEN** ele termina em `erro` com mensagem em pt-BR e o worker segue para o próximo

### Requirement: Ciclo de vida único com progresso
Todo job SHALL rodar por `executar_como_job`, que marca `executando`, entrega ao trabalho um `AbortSignal` e `reportar(progresso, etapa)`, e termina em `concluido` (progresso 100), `erro` (com `mensagem` e `sugestao`) ou `interrompido` (quando abortado). Cada transição e cada mudança de progresso inteiro ou de etapa SHALL ser persistida e emitida no evento SSE `job_atualizado`, com `progresso` (0–100) e `etapa` (texto curto pt-BR).

#### Scenario: Progresso emitido e persistido (teste automatizado)
- **WHEN** o trabalho chama `reportar(40, 'Gerando imagem')` e depois conclui
- **THEN** o barramento recebe `job_atualizado` com `progresso: 40` e `etapa: 'Gerando imagem'`, o banco guarda os mesmos valores e o último evento traz `status: 'concluido'` e `progresso: 100`

#### Scenario: Falha estruturada (teste automatizado)
- **WHEN** o trabalho lança `ErroOperacional` com mensagem e sugestão
- **THEN** o job termina em `erro` com essa `mensagem` e essa `sugestao`

### Requirement: Cancelamento de job
`POST /api/jobs/:id/cancelar` SHALL cancelar um job `pendente` ou `executando`: o pendente não chega a executar e o executando recebe o abort do seu `AbortSignal`. O job cancelado SHALL terminar `interrompido` com `cancelado_em` preenchido. Cancelar um job em outro estado SHALL responder 409 com mensagem em pt-BR; job inexistente, 404.

#### Scenario: Cancelar job executando (teste automatizado)
- **WHEN** um job está executando com um manipulador falso que espera o abort e o cliente chama `POST /api/jobs/:id/cancelar`
- **THEN** o manipulador recebe o abort, o job fica `interrompido` com `cancelado_em` e o próximo job do mesmo recurso começa

#### Scenario: Cancelar job pendente (teste automatizado)
- **WHEN** um job pendente é cancelado
- **THEN** ele fica `interrompido` com `cancelado_em` e o manipulador nunca é chamado

#### Scenario: Cancelar job concluído (teste automatizado)
- **WHEN** o cliente cancela um job `concluido`
- **THEN** a resposta é 409 com `erro` em pt-BR

### Requirement: Rotas de produção assíncronas
`POST /api/render/:id`, `POST /api/render/:id/cena/:ordem`, `POST /api/voz/:id`, `POST /api/voz/:id/cena/:ordem` e `POST /api/exportar/:id` SHALL validar a entrada, enfileirar os jobs e responder `202 { jobs: [{ id, referencia }] }` sem esperar a execução. As validações existentes (404, 400, 422 de pré-condição) SHALL continuar síncronas. As rotas `POST /api/jobs/:id/iniciar` e `POST /api/jobs/:id/concluir` SHALL deixar de existir.

#### Scenario: Renderizar tudo enfileira (teste automatizado)
- **WHEN** `POST /api/render/:id` é chamado num projeto com 2 cenas
- **THEN** a resposta é 202 com 4 jobs cujas referências são `imagem:<id>:cena_1`, `video:<id>:cena_1`, `imagem:<id>:cena_2` e `video:<id>:cena_2`, e os arquivos aparecem depois que o executor os conclui

#### Scenario: Rotas de transição removidas (teste automatizado)
- **WHEN** o cliente chama `POST /api/jobs/:id/iniciar` ou `POST /api/jobs/:id/concluir`
- **THEN** a resposta é 404

### Requirement: Referência padronizada dos jobs
Todo job de produção SHALL gravar `projeto_id` e `referencia` no formato `<tipo>:<projeto_id>:cena_<ordem>` com `tipo` em `voz`, `imagem` ou `video`; a exportação SHALL usar `export:<projeto_id>:final`.

#### Scenario: Referência do export (teste automatizado)
- **WHEN** `POST /api/exportar/:id` enfileira o job
- **THEN** o job tem `referencia` `export:<id>:final` e `projeto_id` igual ao `id`

### Requirement: Heartbeat do SSE
`GET /api/eventos` SHALL enviar o comentário `: ping` a cada 15 s enquanto a conexão estiver aberta, e o barramento de eventos SHALL ser injetado no servidor, sem estado de módulo compartilhado entre instâncias.

#### Scenario: Ping com relógio falso (teste automatizado)
- **WHEN** um cliente SSE está conectado e o relógio falso avança 15 s
- **THEN** o cliente recebe a linha `: ping`

#### Scenario: Instâncias isoladas (teste automatizado)
- **WHEN** duas instâncias do servidor estão no ar e um job muda de status na primeira
- **THEN** só os clientes SSE da primeira recebem o `job_atualizado`

### Requirement: Dock de jobs e gaveta da fila
O dock de jobs SHALL mostrar o job em execução com o componente `progresso_job` (rótulo amigável, porcentagem, etapa e botão cancelar) e o estado da conexão SSE; a gaveta da fila SHALL listar pendentes, em execução, interrompidos e com erro, com as ações cancelar (pendente e executando) e retomar (interrompido).

#### Scenario: Progresso e cancelar no dock (teste automatizado)
- **WHEN** o store da fila recebe um job `executando` com `progresso: 35` e `etapa: 'Gerando imagem'`
- **THEN** o dock mostra "35%", a etapa e um botão "Cancelar" com `aria-label`, que chama `cancelar_job(id)`

#### Scenario: Gaveta com retomar e cancelar (verificação na tela)
- **WHEN** o usuário abre a gaveta com jobs pendentes e interrompidos
- **THEN** vê "Cancelar" nos pendentes e "Retomar" nos interrompidos, e a ação muda o status ao vivo

## MODIFIED Requirements

### Requirement: Retomada de job interrompido
Um job ativo quando o app encerra SHALL reaparecer, ao reabrir, como `interrompido`, com opção de retomar. No boot, todo job `executando` SHALL virar `interrompido`. Retomar SHALL devolver o job a `pendente`, limpar `cancelado_em`, `mensagem` e `progresso`, e acordar o executor, que o executa de novo com os mesmos parâmetros.

#### Scenario: Reabertura após encerramento (C-10, teste automatizado)
- **WHEN** o app é encerrado com um job ativo e reaberto
- **THEN** o job aparece como `interrompido` com opção de retomar

#### Scenario: Retomar reexecuta (teste automatizado)
- **WHEN** um job `interrompido` é retomado com o executor no ar
- **THEN** o manipulador do seu `nome` é chamado com os mesmos `parametros` e o job termina `concluido`
