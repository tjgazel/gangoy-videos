## ADDED Requirements

### Requirement: Tabela de GPUs
A lista de GPUs do painel de recursos SHALL ser renderizada como tabela, com uma linha por GPU (nome, VRAM total e livre).

#### Scenario: Tabela de GPUs renderiza (teste automatizado)
- **WHEN** o painel monta com recursos simulados de 2 GPUs
- **THEN** a tabela `tabela-gpus` é um elemento `table` com 2 linhas de GPU e o console não registra erro

#### Scenario: Painel no app real (verificação na tela)
- **WHEN** o usuário abre a tela onde ficam as GPUs
- **THEN** a tabela de GPUs aparece formatada, sem texto solto de tags

## REMOVED Requirements

### Requirement: Tabela de GPUs com componente do Vuetify 3
**Reason**: O Vuetify sai do app.
**Migration**: Substituído por "Tabela de GPUs", com o mesmo comportamento sem exigir o Vuetify.
