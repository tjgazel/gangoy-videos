# fila-jobs Specification

## Purpose
Fila de jobs com agendador por GPU, prioridade interativo × batch, retomada de jobs interrompidos e monitor global via SSE.

## Requirements

### Requirement: Agendador por GPU
O agendador SHALL executar no máximo um job por placa; jobs em placas distintas SHALL rodar em paralelo e jobs na mesma placa SHALL rodar em série. Jobs do grupo do ComfyUI SHALL ir para a placa livre que os terminaria primeiro, conforme a spec `instancias-comfyui`.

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
Um job ativo quando o app encerra SHALL reaparecer, ao reabrir, como `interrompido`, com opção de retomar. No boot, todo job `executando` SHALL virar `interrompido`. Retomar SHALL valer para jobs `interrompido` e `erro`: o job volta a `pendente`, com `cancelado_em`, `mensagem`, `sugestao` e `progresso` limpos, e o executor o executa de novo com os mesmos parâmetros. Retomar job em outro estado SHALL responder 409 em pt-BR.

#### Scenario: Reabertura após encerramento (C-10, teste automatizado)
- **WHEN** o app é encerrado com um job ativo e reaberto
- **THEN** o job aparece como `interrompido` com opção de retomar

#### Scenario: Retomar reexecuta (teste automatizado)
- **WHEN** um job `interrompido` é retomado com o executor no ar
- **THEN** o manipulador do seu `nome` é chamado com os mesmos `parametros` e o job termina `concluido`

#### Scenario: Tentar de novo um job com erro (teste automatizado)
- **WHEN** um job em `erro`, com `mensagem` e `sugestao`, é retomado e o manipulador falso agora conclui
- **THEN** o manipulador recebe os mesmos `parametros`, o job termina `concluido` e `mensagem` e `sugestao` ficam nulas

#### Scenario: Retomar job concluído (teste automatizado)
- **WHEN** o cliente chama `POST /api/jobs/:id/retomar` num job `concluido`
- **THEN** a resposta é 409 com `erro` em pt-BR e o job continua `concluido`

### Requirement: Monitor global da fila via SSE
O app SHALL exibir em todas as telas uma barra global com o job ativo (rótulo, progresso, GPU), um painel Fila com ações e um toast com ação ao concluir, alimentados por SSE (`/evento`), sem polling nem WebSocket.

#### Scenario: Barra, painel e toast (C-9, teste automatizado e verificação na tela)
- **WHEN** um job muda de status
- **THEN** o stream emite `job_atualizado` a cada mudança, a barra mostra o job ativo, o painel mostra a fila e, ao concluir, aparece um toast com ação

### Requirement: Job de gerar enredo na fila
A geração de enredo SHALL ser registrada na fila como job de `prioridade: "interativo"`, e o cliente SSE SHALL receber `job_atualizado` a cada transição de status (pendente → executando → concluido/erro).

#### Scenario: Prioridade e eventos SSE (F1 C-5, teste automatizado)
- **WHEN** `POST` de gerar enredo é chamado e o job muda de status
- **THEN** a fila contém um job `interativo` e um cliente SSE conectado recebe `job_atualizado` em cada transição

### Requirement: Executor de jobs por GPU
O backend SHALL executar os pendentes da fila persistida com um worker por recurso (cada placa ou `compartilhada`): um job por recurso, recursos distintos em paralelo; em cada recurso, o próximo é o interativo mais antigo ou, sem interativo, o batch mais antigo. O worker de uma placa da lista do ComfyUI SHALL pegar tanto os jobs fixos na placa (como a voz configurada nela) quanto os do grupo do ComfyUI. `render_imagem` e `render_movimento` SHALL entrar no grupo do ComfyUI e gravar a placa ao começar. Job sem manipulador para o seu `nome` SHALL terminar em `erro` com mensagem em pt-BR.

#### Scenario: Série na mesma GPU e paralelo entre GPUs (teste automatizado)
- **WHEN** dois jobs da GPU `0` e um job da GPU `1` são enfileirados com manipuladores falsos controlados pelo teste
- **THEN** os dois jobs da GPU `0` nunca estão `executando` ao mesmo tempo e o job da GPU `1` executa em paralelo ao primeiro

#### Scenario: Interativo antes de batch (teste automatizado)
- **WHEN** a GPU está ocupada, um job batch e depois um interativo são enfileirados nela
- **THEN** ao liberar a GPU o interativo começa antes do batch

#### Scenario: Job sem manipulador (teste automatizado)
- **WHEN** um job com `nome` desconhecido é enfileirado
- **THEN** ele termina em `erro` com mensagem em pt-BR e o worker segue para o próximo

#### Scenario: Voz e imagem na mesma placa (teste automatizado)
- **WHEN** a voz está configurada na placa `1`, a lista do ComfyUI é `["0","1"]`, e são enfileirados um `sintetizar_voz` e dois `render_imagem`
- **THEN** a placa `1` nunca executa a voz e uma imagem ao mesmo tempo, e as imagens podem rodar na placa `0` em paralelo à voz

#### Scenario: Imagem e movimento no mesmo worker (teste automatizado)
- **WHEN** a lista do ComfyUI é `["1"]` e são enfileirados um `render_imagem` e um `render_movimento`
- **THEN** os dois jobs gravam `gpu = "1"` ao começar e nunca estão `executando` ao mesmo tempo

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
O dock de jobs SHALL mostrar o job em execução com o componente `progresso_job` e o estado da conexão SSE. O botão da fila SHALL mostrar "Fila (N)", com N igual ao número de jobs `pendente` e `executando`. A gaveta SHALL listar pendentes, em execução, interrompidos e com erro, com cancelar (pendente e executando), retomar (interrompido e erro) e um link "Ver todos" para a tela Jobs.

#### Scenario: Progresso e cancelar no dock (teste automatizado)
- **WHEN** o store da fila recebe um job `executando` com `progresso: 35` e `etapa: 'Gerando imagem'`
- **THEN** o dock mostra "35%", a etapa e um botão "Cancelar" com `aria-label`, que chama `cancelar_job(id)`

#### Scenario: Contador só com a fila real (teste automatizado)
- **WHEN** o store tem 1 job `executando`, 2 `pendente`, 5 `concluido`, 1 `erro` e 1 `interrompido`
- **THEN** o botão mostra "Fila (3)"

#### Scenario: Gaveta com retomar e cancelar (verificação na tela)
- **WHEN** o usuário abre a gaveta com jobs pendentes, interrompidos e com erro
- **THEN** vê "Cancelar" nos pendentes e "Retomar" nos interrompidos e nos com erro, e a ação muda o status ao vivo

### Requirement: Descartar e limpar jobs
`DELETE /api/jobs/:id` SHALL apagar um job `concluido`, `erro` ou `interrompido`; job `pendente` ou `executando` SHALL dar 409 e job inexistente, 404. `DELETE /api/jobs?status=concluido` SHALL apagar todos os jobs concluídos e responder `{ removidos }`; outro valor de `status` SHALL dar 400. Os demais jobs SHALL ficar intactos.

#### Scenario: Descartar job com erro (teste automatizado)
- **WHEN** o cliente apaga um job `erro` e depois tenta apagar um job `executando`
- **THEN** a primeira resposta é 200 e o job some de `GET /api/jobs`; a segunda é 409 com `erro` em pt-BR

#### Scenario: Limpar concluídos (teste automatizado)
- **WHEN** há 3 jobs `concluido`, 1 `pendente` e 1 `erro` e o cliente chama `DELETE /api/jobs?status=concluido`
- **THEN** a resposta é `{ removidos: 3 }` e `GET /api/jobs` lista só o pendente e o com erro

### Requirement: Histórico paginado
`GET /api/jobs/historico?pagina=<n>&status=<s>` SHALL devolver `{ jobs, total, pagina, por_pagina }`, com 50 jobs por página, do mais novo para o mais antigo. `pagina` começa em 1 e o padrão é 1; `status` é opcional e filtra por situação. `pagina` menor que 1 ou não numérica, ou `status` desconhecido, SHALL dar 400 em pt-BR.

#### Scenario: Páginas de 50 (teste automatizado)
- **WHEN** há 120 jobs e o cliente pede as páginas 1 e 3
- **THEN** a página 1 traz os 50 mais novos e a página 3 traz os 20 mais antigos, ambas com `total` 120 e `por_pagina` 50

#### Scenario: Filtro por situação (teste automatizado)
- **WHEN** há 60 jobs `concluido` e 3 em `erro` e o cliente pede `status=erro`
- **THEN** a resposta traz só os 3 com erro e `total` 3

### Requirement: Limpeza do histórico por idade
No boot e a cada 24 horas, o servidor SHALL apagar os jobs `concluido` com `finalizado_em` de mais de 7 dias e os `erro` ou `interrompido` de mais de 30 dias. Jobs `pendente` ou `executando` SHALL ficar sempre. Um job `erro` SHALL ficar enquanto for o mais recente da sua `referencia`. A remoção SHALL ser anunciada aos clientes como as demais.

#### Scenario: Limpeza pelos prazos (teste automatizado)
- **WHEN** com um relógio falso, há jobs `concluido` terminados há 8 e há 6 dias, `erro` de 31 e de 29 dias (cada um com um job mais novo na mesma referência) e um `pendente` criado há 40 dias, e a limpeza roda
- **THEN** saem só o concluído de 8 dias e o erro de 31 dias, e os outros três continuam

#### Scenario: Último erro da referência fica (teste automatizado)
- **WHEN** um job `erro` terminado há 40 dias é o mais recente da referência `enredo:p1:ep_2_b1`, e a limpeza roda
- **THEN** ele continua, e o episódio 2 segue no estado "erro"

### Requirement: Alerta de jobs com erro
Com um ou mais jobs em `erro`, o dock SHALL mostrar um alerta persistente com o número de erros, que leva à tela Jobs filtrada por erro. Sem jobs em `erro`, o alerta SHALL sumir. O toast de fim de job SHALL ter a ação "Ver jobs", que abre a mesma tela.

#### Scenario: Alerta com contagem (teste automatizado)
- **WHEN** o store tem 2 jobs em `erro`, e um deles depois é retomado
- **THEN** o dock mostra o alerta com "2 com erro" e, após a retomada, "1 com erro"

#### Scenario: Alerta leva à tela (verificação na tela)
- **WHEN** o usuário clica no alerta de erro do dock
- **THEN** abre a tela Jobs com o filtro "Erro" ativo

### Requirement: Tela Jobs
A tela `/jobs` (item "Jobs" no menu lateral) SHALL listar o histórico paginado com filtro por situação e SHALL recarregar a página quando um job muda ou é removido. Cada linha SHALL ter rótulo, projeto, GPU, criação, término com duração e, nos com erro, mensagem e sugestão. As ações SHALL ser cancelar, tentar de novo e descartar, conforme o estado, e "Limpar concluídos".

#### Scenario: Lista e filtro (teste automatizado)
- **WHEN** a tela monta com jobs em 4 situações e o usuário escolhe o filtro "Erro"
- **THEN** só os jobs em `erro` aparecem, cada um com a mensagem e a sugestão

#### Scenario: Troca de página (teste automatizado)
- **WHEN** a API falsa informa `total` 120 e o usuário vai para a página 2
- **THEN** a tela pede `pagina=2` com o filtro atual e mostra 3 páginas na paginação

#### Scenario: Ações por estado (teste automatizado)
- **WHEN** a tela mostra um job `pendente`, um `erro` e um `concluido`
- **THEN** o pendente tem "Cancelar", o com erro tem "Tentar de novo" e "Descartar", e o concluído tem "Descartar"

#### Scenario: Limpar concluídos na tela (verificação na tela)
- **WHEN** o usuário clica em "Limpar concluídos" e confirma
- **THEN** os concluídos somem da lista e o restante do histórico continua

### Requirement: Seleção e ações em lote
Cada linha da tela Jobs SHALL ter uma caixa de seleção, e o cabeçalho SHALL ter "selecionar todos" da página mostrada. Com seleção, SHALL aparecer "Tentar de novo (N)", sobre os selecionados em `erro` ou `interrompido`, retomados do mais antigo para o mais novo, e "Descartar (N)", sobre os finalizados. A seleção SHALL ser limpa ao trocar de página ou de filtro.

#### Scenario: Selecionar todos e descartar (teste automatizado)
- **WHEN** a página mostra 2 jobs `erro`, 1 `concluido` e 1 `pendente`, o usuário marca "selecionar todos" e clica em "Descartar (3)"
- **THEN** `descartar_job` é chamado para os 3 finalizados, nunca para o pendente, e a seleção fica vazia

#### Scenario: Tentar de novo em ordem cronológica (teste automatizado)
- **WHEN** o usuário seleciona 3 jobs em `erro` criados às 10h, 9h e 11h e clica em "Tentar de novo (3)"
- **THEN** `retomar_job` é chamado na ordem 9h, 10h, 11h, um depois do outro

#### Scenario: Seleção limpa ao trocar de filtro (teste automatizado)
- **WHEN** há 2 jobs selecionados e o usuário troca o filtro
- **THEN** nenhum job fica selecionado e a barra de ações em lote some

#### Scenario: Ações em lote na tela (verificação na tela)
- **WHEN** o usuário marca alguns jobs com erro e clica em "Descartar (N)"
- **THEN** eles somem da lista, o alerta do dock diminui na mesma quantidade e "Limpar concluídos" continua no lugar

### Requirement: Término do job registrado
O job SHALL ter `finalizado_em`, gravado pelo relógio do servidor quando passa a `concluido`, `erro` ou `interrompido`, e nulo enquanto está `pendente` ou `executando`. Retomar SHALL limpar o campo.

#### Scenario: Término gravado e limpo (teste automatizado)
- **WHEN** com um relógio falso em T, um job conclui; outro falha e depois é retomado
- **THEN** o primeiro tem `finalizado_em` T, e o segundo tem `finalizado_em` T após a falha e nulo após a retomada

### Requirement: Rotas de produção assíncronas por cena
`POST /api/render/:id/cena/:ordem`, `POST /api/voz/:id`, `POST /api/voz/:id/cena/:ordem` e `POST /api/exportar/:id` SHALL validar a entrada, enfileirar os jobs e responder `202 { jobs: [{ id, referencia }] }` sem esperar a execução. As validações existentes (404, 400, 422 de pré-condição) SHALL continuar síncronas. As rotas `POST /api/jobs/:id/iniciar`, `POST /api/jobs/:id/concluir` e `POST /api/render/:id` (renderizar todas as cenas) SHALL deixar de existir.

#### Scenario: Render da cena enfileira (teste automatizado)
- **WHEN** `POST /api/render/:id/cena/:ordem` é chamado numa cena válida
- **THEN** a resposta é 202 com o job `imagem:<id>:cena_<ordem>`, e o PNG aparece depois que o executor o conclui

#### Scenario: Rotas de transição removidas (teste automatizado)
- **WHEN** o cliente chama `POST /api/jobs/:id/iniciar`, `POST /api/jobs/:id/concluir` ou `POST /api/render/:id`
- **THEN** a resposta é 404
