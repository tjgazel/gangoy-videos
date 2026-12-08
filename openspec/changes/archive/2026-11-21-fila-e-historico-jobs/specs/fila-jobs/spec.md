## MODIFIED Requirements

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

## ADDED Requirements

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

### Requirement: Momento de término do job
O job SHALL ter `finalizado_em`, gravado pelo relógio do servidor quando passa a `concluido`, `erro` ou `interrompido`, e nulo enquanto está `pendente` ou `executando`. Retomar SHALL limpar o campo. A migration SHALL preencher os jobs já finalizados com `cancelado_em` ou, sem ele, `criado_em`.

#### Scenario: Término gravado e limpo (teste automatizado)
- **WHEN** com um relógio falso em T, um job conclui; outro falha e depois é retomado
- **THEN** o primeiro tem `finalizado_em` T, e o segundo tem `finalizado_em` T após a falha e nulo após a retomada

#### Scenario: Migration preenche os antigos (teste automatizado)
- **WHEN** a migration roda num banco com um job `concluido`, um `interrompido` com `cancelado_em` e um `pendente`
- **THEN** o concluído fica com `finalizado_em` igual a `criado_em`, o interrompido igual a `cancelado_em` e o pendente nulo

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
