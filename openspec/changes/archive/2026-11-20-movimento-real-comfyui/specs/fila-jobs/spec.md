# Spec Delta

## MODIFIED Requirements

### Requirement: Executor de jobs por GPU
O backend SHALL executar os pendentes da fila persistida com um worker por recurso (GPU ou `compartilhada`): um job por recurso, recursos distintos em paralelo; em cada recurso, o próximo é o interativo mais antigo ou, sem interativo, o batch mais antigo. `render_imagem` e `render_movimento` SHALL ir para a GPU do ComfyUI da configuração (padrão `0`). Job sem manipulador para o seu `nome` SHALL terminar em `erro` com mensagem em pt-BR.

#### Scenario: Série na mesma GPU e paralelo entre GPUs (teste automatizado)
- **WHEN** dois jobs da GPU `0` e um job da GPU `1` são enfileirados com manipuladores falsos controlados pelo teste
- **THEN** os dois jobs da GPU `0` nunca estão `executando` ao mesmo tempo e o job da GPU `1` executa em paralelo ao primeiro

#### Scenario: Interativo antes de batch (teste automatizado)
- **WHEN** a GPU está ocupada, um job batch e depois um interativo são enfileirados nela
- **THEN** ao liberar a GPU o interativo começa antes do batch

#### Scenario: Job sem manipulador (teste automatizado)
- **WHEN** um job com `nome` desconhecido é enfileirado
- **THEN** ele termina em `erro` com mensagem em pt-BR e o worker segue para o próximo

#### Scenario: Imagem e movimento no mesmo worker (teste automatizado)
- **WHEN** a GPU do ComfyUI está configurada como `1` e são enfileirados um `render_imagem` e um `render_movimento`
- **THEN** os dois jobs ficam com `gpu = "1"` e nunca estão `executando` ao mesmo tempo
