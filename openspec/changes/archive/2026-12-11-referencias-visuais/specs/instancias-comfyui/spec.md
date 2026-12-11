## ADDED Requirements

### Requirement: Job de candidata no grupo do ComfyUI
O job `render_referencia` SHALL entrar na fila sem placa fixa, no grupo do ComfyUI, com as mesmas regras de escolha de placa e de tempo estimado dos outros jobs do grupo, gravando a placa em `gpu` ao começar e usando só a instância dessa placa.

#### Scenario: Candidatas nas duas placas (teste automatizado)
- **WHEN** há duas placas no grupo, sem histórico de tempo, e chegam os 4 jobs `render_referencia` de uma ficha
- **THEN** as duas placas executam ao mesmo tempo, dois jobs por vez, e cada job usa a URL da porta da sua placa
