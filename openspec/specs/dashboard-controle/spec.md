# dashboard-controle Specification

## Purpose
Permite o monitoramento de recursos de hardware (CPU, RAM, GPU) e o status global da fila de execução de tarefas do sistema.

## Requirements

### Requirement: Tabela de GPUs com componente do Vuetify 3
A lista de GPUs do Dashboard SHALL ser renderizada como tabela do Vuetify 3, com uma linha por GPU (nome, VRAM total e livre).

#### Scenario: Tabela de GPUs renderiza (teste automatizado)
- **WHEN** o Dashboard monta com recursos simulados de 2 GPUs
- **THEN** a tabela `tabela-gpus` é um elemento `table` com 2 linhas de GPU e o console não registra componente desconhecido

#### Scenario: Dashboard no app real (verificação na tela)
- **WHEN** o usuário abre o Dashboard
- **THEN** a tabela de GPUs aparece formatada, sem texto solto de tags

### Requirement: Recursos de hardware na tela Sistema
O sistema SHALL mostrar na tela Sistema (`/sistema`) o uso de CPU, RAM e as GPUs detectadas, junto com as ferramentas, sem textos de desenvolvimento (comandos de terminal ou códigos de critério).

#### Scenario: Recursos e ferramentas no Sistema (teste automatizado)
- **WHEN** o usuário acessa a tela Sistema com a API simulada
- **THEN** vê CPU, RAM, a lista de GPUs e a seção de ferramentas, sem os textos "critério C-1" e "npm run dev:api"

#### Scenario: Rotas antigas removidas (teste automatizado)
- **WHEN** o router é inspecionado
- **THEN** não existem as rotas `/pipeline` e `/ferramentas`, e `/sistema` existe

### Requirement: Status da fila na tela Sistema
A tela Sistema SHALL mostrar a contagem de jobs em cada estado da fila (pendentes, ativos, concluídos, com erro), cada estado com texto e ícone.

#### Scenario: Contagem da fila (verificação na tela)
- **WHEN** o usuário abre a tela Sistema com jobs na fila
- **THEN** vê a contagem por estado, cada uma com texto e ícone além da cor
