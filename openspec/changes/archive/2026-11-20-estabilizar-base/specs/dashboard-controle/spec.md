## MODIFIED Requirements

### Requirement: Monitoramento de recursos de hardware
O sistema SHALL fornecer informações em tempo real sobre o uso de CPU, RAM e o estado de disponibilidade das GPUs detectadas.

#### Scenario: Visualização de recursos no dashboard
- **WHEN** o usuário acessa o Dashboard
- **THEN** o sistema deve exibir o uso atual de CPU, RAM e a lista de GPUs disponíveis (verificação na tela)

### Requirement: Status global da fila
O sistema SHALL permitir o monitoramento do estado atual da fila de tarefas (pendentes, ativos, concluídos, com erro).

#### Scenario: Verificação de status da fila
- **WHEN** o sistema inicia ou atualiza o dashboard
- **THEN** o sistema deve exibir a contagem de jobs em cada estado da fila (verificação na tela)

## ADDED Requirements

### Requirement: Tabela de GPUs com componente do Vuetify 3
A lista de GPUs do Dashboard SHALL ser renderizada como tabela do Vuetify 3, com uma linha por GPU (nome, VRAM total e livre).

#### Scenario: Tabela de GPUs renderiza (teste automatizado)
- **WHEN** o Dashboard monta com recursos simulados de 2 GPUs
- **THEN** a tabela `tabela-gpus` é um elemento `table` com 2 linhas de GPU e o console não registra componente desconhecido

#### Scenario: Dashboard no app real (verificação na tela)
- **WHEN** o usuário abre o Dashboard
- **THEN** a tabela de GPUs aparece formatada, sem texto solto de tags
