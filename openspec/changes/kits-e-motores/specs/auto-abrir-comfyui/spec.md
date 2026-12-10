## MODIFIED Requirements

### Requirement: Auto-início do ComfyUI no carregamento
Ao iniciar, o backend SHALL tentar deixar ativa uma instância do ComfyUI por placa da lista efetiva (spec `instancias-comfyui`), cada uma em `127.0.0.1:<porta da placa>`: se o health check da porta responde, não lança nada para aquela placa; senão, com o repo em `ferramentas/comfyui/` e as dependências ok, lança o processo com o Python embutido, `--cuda-device <placa>` e `--port <porta>`, e aguarda o health check com timeout. As placas SHALL ser iniciadas uma depois da outra. Com o repo ausente SHALL NOT lançar nada, nem conflitar com instância já ativa na porta.

#### Scenario: ComfyUI já ativo (teste automatizado)
- **WHEN** o backend inicia com a lista `["0"]` e `127.0.0.1:8188` já responde ao health check
- **THEN** o auto-início não faz nada: nenhum novo processo é lançado e o health check continua respondendo

#### Scenario: ComfyUI inativo com repo instalado (teste automatizado)
- **WHEN** o backend inicia, `:8188` não responde, e o repo está presente com as dependências ok
- **THEN** o backend lança o processo do ComfyUI com o Python embutido e, quando ele responde ao health check, considera-o pronto

#### Scenario: Repo ausente (teste automatizado)
- **WHEN** o backend inicia e o repo em `ferramentas/comfyui/` não existe
- **THEN** o auto-início não faz nada e o painel Ferramentas continua exibindo o "Instalar" como caminho para obter o ComfyUI

#### Scenario: Timeout de subida (teste automatizado)
- **WHEN** o backend lançou o ComfyUI e ele não respondeu dentro do timeout
- **THEN** o auto-início registra a falha daquela placa sem novas tentativas, segue para a próxima placa, e o painel reporta aquela instância como ausente

#### Scenario: GPU configurada (teste automatizado)
- **WHEN** a lista efetiva é `["1"]` e o auto-início lança o processo
- **THEN** os argumentos incluem `--cuda-device 1 --port 8188` e o ambiente traz `CUDA_DEVICE_ORDER=PCI_BUS_ID`

#### Scenario: Duas placas (teste automatizado)
- **WHEN** a lista efetiva é `["0","1"]` e nenhuma porta responde
- **THEN** são lançados dois processos, um com `--cuda-device 0 --port 8188` e outro com `--cuda-device 1 --port 8189`, ambos com `CUDA_DEVICE_ORDER=PCI_BUS_ID` no ambiente

### Requirement: Encerramento do ComfyUI lançado pela API
Quando a API para, ela SHALL encerrar a árvore de processos de cada instância do ComfyUI que ela mesma lançou nesta execução. Uma instância que já estava ativa antes (health check respondendo no boot) SHALL NOT ser encerrada. O Ollama SHALL NOT ser encerrado em nenhum caso.

#### Scenario: ComfyUI lançado pela API (teste automatizado)
- **WHEN** o auto-início lançou duas instâncias (PIDs registrados) e a API para
- **THEN** o encerrador falso recebe cada PID uma vez

#### Scenario: ComfyUI já ativo (teste automatizado)
- **WHEN** a instância da 8188 já respondia no boot, a da 8189 foi lançada, e a API para
- **THEN** o encerrador falso recebe só o PID da 8189

#### Scenario: Fechar o app encerra o ComfyUI (verificação na tela)
- **WHEN** o app empacotado lançou as instâncias e o usuário fecha o app
- **THEN** `netstat -ano | findstr "8188 8189"` não mostra nada ouvindo
