# Spec Delta

## REMOVED Requirements

### Requirement: Monitoramento de recursos de hardware
**Reason**: O Dashboard deixa de existir; os recursos passam para a tela Sistema (requisito "Recursos de hardware na tela Sistema").
**Migration**: Use `/sistema`; a API `GET /api/recursos` não muda.

### Requirement: Status global da fila
**Reason**: Passa para a tela Sistema e o dock de jobs (requisito "Status da fila na tela Sistema").
**Migration**: Use `/sistema`; o store da fila não muda.

## ADDED Requirements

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
