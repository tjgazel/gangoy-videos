## ADDED Requirements

### Requirement: Encerramento do ComfyUI lançado pela API
Quando a API para, ela SHALL encerrar a árvore de processos do ComfyUI que ela mesma lançou nesta execução. Um ComfyUI que já estava ativo antes (health check respondendo no boot) SHALL NOT ser encerrado. O Ollama SHALL NOT ser encerrado em nenhum caso.

#### Scenario: ComfyUI lançado pela API (teste automatizado)
- **WHEN** o auto-início lançou o ComfyUI (PID registrado) e a API para
- **THEN** o encerrador falso recebe o PID uma vez

#### Scenario: ComfyUI já ativo (teste automatizado)
- **WHEN** o ComfyUI já respondia no boot (nada foi lançado) e a API para
- **THEN** o encerrador falso não é chamado

#### Scenario: Fechar o app encerra o ComfyUI (verificação na tela)
- **WHEN** o app empacotado lançou o ComfyUI e o usuário fecha o app
- **THEN** `netstat -ano | findstr 8188` não mostra nada ouvindo
