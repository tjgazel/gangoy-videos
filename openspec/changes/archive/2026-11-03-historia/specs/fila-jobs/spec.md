## ADDED Requirements

### Requirement: Job de gerar enredo na fila
A geração de enredo SHALL ser registrada na fila como job de `prioridade: "interativo"`, e o cliente SSE SHALL receber `job_atualizado` a cada transição de status (pendente → executando → concluido/erro).

#### Scenario: Prioridade e eventos SSE (F1 C-5, teste automatizado)
- **WHEN** `POST` de gerar enredo é chamado e o job muda de status
- **THEN** a fila contém um job `interativo` e um cliente SSE conectado recebe `job_atualizado` em cada transição
