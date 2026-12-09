## MODIFIED Requirements

### Requirement: Nenhum caminho ou porta fora da configuração
O código do backend SHALL NOT usar `process.cwd()`, as portas `8188` e `11434` nem o caminho `python.exe` fora do módulo de configuração.

#### Scenario: Varredura do backend (teste automatizado)
- **WHEN** o teste varre `backend/` procurando `process.cwd()`, `8188`, `11434` e `python.exe` fora de `backend/nucleo/config.ts`, ignorando comentários
- **THEN** nenhuma ocorrência é encontrada
