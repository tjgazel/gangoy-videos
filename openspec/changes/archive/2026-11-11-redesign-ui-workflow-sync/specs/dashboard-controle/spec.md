# Spec Delta

## Purpose

Permite o monitoramento de recursos de hardware (CPU, RAM, GPU) e o status global da fila de execução de tarefas do sistema.

## ADDED Requirements

### Requirement: Monitoramento de recursos de hardware
O sistema SHALL fornecer informações em tempo real sobre o uso de CPU, RAM e o estado de disponibilidade das GPUs detectadas.

#### Scenario: Visualização de recursos no dashboard
- **WHEN** o usuário acessa o Dashboard
- **THEN** o sistema deve exibir o uso atual de CPU, RAM e a lista de GPUs disponíveis

### Requirement: Status global da fila
O sistema SHALL permitir o monitoramento do estado atual da fila de tarefas (pendentes, ativos, concluídos, com erro).

#### Scenario: Verificação de status da fila
- **WHEN** o sistema inicia ou atualiza o dashboard
- **THEN** o sistema deve exibir a contagem de jobs em cada estado da fila

