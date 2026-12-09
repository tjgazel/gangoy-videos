## MODIFIED Requirements

### Requirement: Reinício da API depois da troca
Depois de responder a uma troca de workspace, a API SHALL encerrar com o código 75. O main do Electron e o `electron/scripts/dev.cjs` SHALL subi-la de novo quando a saída for 75. A tela SHALL esperar `GET /api/status` voltar e recarregar.

#### Scenario: Supervisor reinicia com 75 (teste automatizado)
- **WHEN** o processo da API sai com 75 e, depois, com 1
- **THEN** o supervisor sobe a API de novo só no primeiro caso
